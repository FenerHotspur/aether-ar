import * as THREE from 'three';
import { ARCameraStatus, ARTrackingSource } from './types';

export interface ARTrackingCallbacks {
  onCameraStatusChange: (status: ARCameraStatus, errorMessage?: string) => void;
  onGyroStateChange: (active: boolean) => void;
}

export class ARTrackingSystem {
  private videoEl: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private source: ARTrackingSource = 'simulator';
  private callbacks: ARTrackingCallbacks;

  // Target & damped orientation angles (radians)
  private targetYaw = 0;
  private targetPitch = -0.05;
  private currentYaw = 0;
  private currentPitch = -0.05;

  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private dragMoved = false;
  private lastPointer = { x: 0, y: 0 };

  private keysPressed: Record<string, boolean> = {};
  private sensitivity = 1.0;

  // Optional gyroscope state
  private gyroEnabled = false;
  private gyroBaseAlpha: number | null = null;
  private gyroYawOffset = 0;
  private gyroPitchOffset = 0;

  private boundElement: HTMLElement | null = null;

  constructor(callbacks: ARTrackingCallbacks) {
    this.callbacks = callbacks;
  }

  public setSensitivity(value: number): void {
    this.sensitivity = THREE.MathUtils.clamp(value, 0.3, 2.5);
  }

  public attach(element: HTMLElement, videoElement: HTMLVideoElement | null): void {
    this.boundElement = element;
    this.videoEl = videoElement;

    element.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  public setVideoElement(videoElement: HTMLVideoElement | null): void {
    this.videoEl = videoElement;
    if (this.videoEl && this.stream) {
      this.videoEl.srcObject = this.stream;
      this.videoEl.play().catch(() => {});
    }
  }

  public async setSource(nextSource: ARTrackingSource): Promise<void> {
    this.source = nextSource;

    if (nextSource === 'simulator') {
      this.stopCameraStream();
      this.callbacks.onCameraStatusChange('simulator');
      return;
    }

    if (nextSource === 'streetview') {
      this.stopCameraStream();
      this.callbacks.onCameraStatusChange('streetview');
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      this.callbacks.onCameraStatusChange(
        'unavailable',
        'Bu tarayıcıda kamera API desteği bulunamadı.',
      );
      return;
    }

    this.callbacks.onCameraStatusChange('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (this.source !== 'camera') {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      this.stream = stream;
      if (this.videoEl) {
        this.videoEl.srcObject = stream;
        await this.videoEl.play().catch(() => {});
      }
      this.callbacks.onCameraStatusChange('active');
      await this.tryEnableGyroscope();
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Kamera izni verilmedi. Street View veya Simülatör modunu kullanabilirsiniz.'
          : 'Kamera akışı başlatılamadı (cihazda aktif arka kamera bulunamayabilir).';
      this.callbacks.onCameraStatusChange('denied', msg);
    }
  }

  public async tryEnableGyroscope(): Promise<boolean> {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return false;
    }

    const DevOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof DevOrient.requestPermission === 'function') {
      try {
        const res = await DevOrient.requestPermission();
        if (res !== 'granted') return false;
      } catch {
        return false;
      }
    }

    if (!this.gyroEnabled) {
      window.addEventListener('deviceorientation', this.onDeviceOrientation);
      this.gyroEnabled = true;
      this.gyroBaseAlpha = null;
      this.callbacks.onGyroStateChange(true);
    }
    return true;
  }

  public setHeadingPitchDeg(headingDeg: number, pitchDeg: number): void {
    // Three.js yaw = -headingRad
    this.targetYaw = THREE.MathUtils.degToRad(-headingDeg);
    this.currentYaw = this.targetYaw;
    this.targetPitch = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(pitchDeg, -45, 45),
    );
    this.currentPitch = this.targetPitch;
    this.gyroBaseAlpha = null;
    this.gyroYawOffset = 0;
    this.gyroPitchOffset = 0;
  }

  public resetOrientation(): void {
    this.targetYaw = 0;
    this.targetPitch = -0.05;
    this.gyroBaseAlpha = null;
    this.gyroYawOffset = 0;
    this.gyroPitchOffset = 0;
  }

  public didDragJustOccur(): boolean {
    return this.dragMoved;
  }

  private onDeviceOrientation = (ev: DeviceOrientationEvent): void => {
    if (ev.alpha === null || ev.beta === null) return;
    if (this.gyroBaseAlpha === null) {
      this.gyroBaseAlpha = ev.alpha;
    }
    let deltaAlpha = ev.alpha - this.gyroBaseAlpha;
    if (deltaAlpha > 180) deltaAlpha -= 360;
    if (deltaAlpha < -180) deltaAlpha += 360;

    this.gyroYawOffset = THREE.MathUtils.degToRad(deltaAlpha) * 0.9;
    const pitchDeg = THREE.MathUtils.clamp(ev.beta - 75, -45, 45);
    this.gyroPitchOffset = THREE.MathUtils.degToRad(pitchDeg) * 0.7;
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.isDragging = true;
    this.dragMoved = false;
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;

    const totalMove =
      Math.abs(e.clientX - this.pointerDownPos.x) +
      Math.abs(e.clientY - this.pointerDownPos.y);
    if (totalMove > 6) {
      this.dragMoved = true;
    }

    const rotFactor = 0.0032 * this.sensitivity;
    this.targetYaw -= dx * rotFactor;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - dy * rotFactor,
      -0.75,
      0.65,
    );
  };

  private onPointerUp = (): void => {
    this.isDragging = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    this.keysPressed[e.code] = true;
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed[e.code] = false;
  };

  public update(delta: number, camera: THREE.PerspectiveCamera): {
    yaw: number;
    pitch: number;
    headingDeg: number;
    pitchDeg: number;
  } {
    const keyTurnSpeed = 1.45 * this.sensitivity;
    if (this.keysPressed['KeyA'] || this.keysPressed['ArrowLeft']) {
      this.targetYaw += keyTurnSpeed * delta;
    }
    if (this.keysPressed['KeyD'] || this.keysPressed['ArrowRight']) {
      this.targetYaw -= keyTurnSpeed * delta;
    }
    if (this.keysPressed['KeyW'] || this.keysPressed['ArrowUp']) {
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch + keyTurnSpeed * 0.7 * delta,
        -0.75,
        0.65,
      );
    }
    if (this.keysPressed['KeyS'] || this.keysPressed['ArrowDown']) {
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - keyTurnSpeed * 0.7 * delta,
        -0.75,
        0.65,
      );
    }

    const desiredYaw = this.targetYaw + this.gyroYawOffset;
    const desiredPitch = THREE.MathUtils.clamp(
      this.targetPitch + this.gyroPitchOffset,
      -0.8,
      0.7,
    );

    this.currentYaw = THREE.MathUtils.damp(this.currentYaw, desiredYaw, 10, delta);
    this.currentPitch = THREE.MathUtils.damp(
      this.currentPitch,
      desiredPitch,
      10,
      delta,
    );

    camera.rotation.order = 'YXZ';
    camera.rotation.y = this.currentYaw;
    camera.rotation.x = this.currentPitch;

    const headingDeg =
      ((THREE.MathUtils.radToDeg(-this.currentYaw) % 360) + 360) % 360;
    const pitchDeg = THREE.MathUtils.radToDeg(this.currentPitch);

    return {
      yaw: this.currentYaw,
      pitch: this.currentPitch,
      headingDeg,
      pitchDeg,
    };
  }

  private stopCameraStream(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
  }

  public dispose(): void {
    this.stopCameraStream();
    if (this.boundElement) {
      this.boundElement.removeEventListener('pointerdown', this.onPointerDown);
    }
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    if (this.gyroEnabled) {
      window.removeEventListener('deviceorientation', this.onDeviceOrientation);
      this.gyroEnabled = false;
    }
  }
}
