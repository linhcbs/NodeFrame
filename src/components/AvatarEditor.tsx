import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  Download,
  FlipHorizontal2,
  FlipVertical2,
  Grid,
  Maximize2,
  RefreshCcw,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { recordFrameDownload } from '../lib/api.ts';
import { createDownloadAttemptId } from '../lib/analytics.ts';
import { useToast } from '../context/ToastContext.tsx';

const SAMPLE_PORTRAIT_URL = '/src/assets/images/sample_portrait_student_1797055270464.jpg';

interface AvatarEditorProps {
  frameName: string;
  frameSlug: string;
  frameImageUrl: string;
  frameWidth: number;
  frameHeight: number;
  onStatsUpdate?: (counts: { viewCount: number; downloadCount: number }) => void;
}

interface PointerPos {
  x: number;
  y: number;
}

// 2x2 Canvas linear orientation matrix [a, b, c, d] representing D4 screen-space transforms
type TransformMatrix = [number, number, number, number];

const IDENTITY_MATRIX: TransformMatrix = [1, 0, 0, 1];
const ROTATE_CW_MATRIX: TransformMatrix = [0, 1, -1, 0];
const ROTATE_CCW_MATRIX: TransformMatrix = [0, -1, 1, 0];
const FLIP_H_MATRIX: TransformMatrix = [-1, 0, 0, 1];
const FLIP_V_MATRIX: TransformMatrix = [1, 0, 0, -1];

function multiplyMatrix(left: TransformMatrix, right: TransformMatrix): TransformMatrix {
  const [a1, b1, c1, d1] = left;
  const [a2, b2, c2, d2] = right;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
  ];
}

function isIdentityMatrix(m: TransformMatrix): boolean {
  return m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1;
}

function isMirroredMatrix(m: TransformMatrix): boolean {
  return m[0] * m[3] - m[1] * m[2] < 0;
}

function getEffectiveRotationDeg(m: TransformMatrix): number {
  // Factor out screen-space horizontal flip if mirrored to report intuitive clockwise angle
  const [a, b] = isMirroredMatrix(m) ? multiplyMatrix(FLIP_H_MATRIX, m) : m;
  if (a === 1 && b === 0) return 0;
  if (a === 0 && b === 1) return 90;
  if (a === -1 && b === 0) return 180;
  return 270;
}

function getOrientedDimensions(img: HTMLImageElement, m: TransformMatrix): { w: number; h: number } {
  const swapped = Math.abs(m[0]) === 0;
  return swapped
    ? { w: img.naturalHeight, h: img.naturalWidth }
    : { w: img.naturalWidth, h: img.naturalHeight };
}

export function AvatarEditor({
  frameName,
  frameSlug,
  frameImageUrl,
  frameWidth,
  frameHeight,
  onStatsUpdate,
}: AvatarEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const downloadLockRef = useRef(false);
  const { showToast } = useToast();

  const [frameImg, setFrameImg] = useState<HTMLImageElement | null>(null);
  const [photoImg, setPhotoImg] = useState<HTMLImageElement | null>(null);
  const [photoLabel, setPhotoLabel] = useState<string>('');
  const [isSamplePhoto, setIsSamplePhoto] = useState(false);
  const [frameLoadError, setFrameLoadError] = useState(false);

  const [scale, setScale] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [transformMatrix, setTransformMatrix] = useState<TransformMatrix>(IDENTITY_MATRIX);
  const [showGrid, setShowGrid] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Active pointer tracking for smooth drag & multi-touch pinch-to-zoom
  const pointersRef = useRef<Map<number, PointerPos>>(new Map());
  const lastPinchDistRef = useRef<number | null>(null);
  const lastCenterRef = useRef<PointerPos | null>(null);

  const targetW = Math.max(frameWidth || 800, 200);
  const targetH = Math.max(frameHeight || 800, 200);

  // Load transparent PNG frame
  useEffect(() => {
    setFrameLoadError(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setFrameImg(img);
    img.onerror = () => setFrameLoadError(true);
    img.src = frameImageUrl;
  }, [frameImageUrl]);

  const computeCoverScale = useCallback(
    (img: HTMLImageElement, matrix: TransformMatrix = IDENTITY_MATRIX) => {
      const { w, h } = getOrientedDimensions(img, matrix);
      const scaleX = targetW / w;
      const scaleY = targetH / h;
      return Math.max(scaleX, scaleY);
    },
    [targetW, targetH],
  );

  const loadPhotoFromUrl = useCallback(
    (url: string, label: string, sample: boolean) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        setPhotoImg(img);
        setPhotoLabel(label);
        setIsSamplePhoto(sample);
        setTransformMatrix(IDENTITY_MATRIX);
        setScale(computeCoverScale(img, IDENTITY_MATRIX));
        setOffsetX(0);
        setOffsetY(0);
      };
      img.onerror = () => {
        showToast('Could not load that image. Try another photo.', 'error');
      };
      img.src = url;
    },
    [computeCoverScale, showToast],
  );

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPEG, or WebP).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadPhotoFromUrl(reader.result, file.name, false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Shared non-destructive composition renderer for both preview and lossless PNG export
  const renderComposition = useCallback(
    (ctx: CanvasRenderingContext2D, includeGuide: boolean) => {
      ctx.clearRect(0, 0, targetW, targetH);

      if (photoImg) {
        const [a, b, c, d] = transformMatrix;
        ctx.save();
        ctx.translate(targetW / 2 + offsetX, targetH / 2 + offsetY);
        ctx.transform(a, b, c, d, 0, 0);
        ctx.scale(scale, scale);
        ctx.drawImage(
          photoImg,
          -photoImg.naturalWidth / 2,
          -photoImg.naturalHeight / 2,
        );
        ctx.restore();
      }

      if (frameImg) {
        ctx.drawImage(frameImg, 0, 0, targetW, targetH);
      }

      if (includeGuide) {
        ctx.save();
        ctx.strokeStyle = 'rgba(145, 179, 245, 0.45)';
        ctx.lineWidth = Math.max(1, targetW / 400);
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(targetW / 2, 0);
        ctx.lineTo(targetW / 2, targetH);
        ctx.moveTo(0, targetH / 2);
        ctx.lineTo(targetW, targetH / 2);
        ctx.stroke();
        ctx.restore();
      }
    },
    [frameImg, photoImg, transformMatrix, scale, offsetX, offsetY, targetW, targetH],
  );

  // Draw live composition onto preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = targetW;
    canvas.height = targetH;
    renderComposition(ctx, showGrid);
  }, [renderComposition, showGrid, targetW, targetH]);

  const getMinScale = useCallback(() => {
    if (!photoImg) return 0.2;
    const { w, h } = getOrientedDimensions(photoImg, transformMatrix);
    return Math.min(targetW / w, targetH / h) * 0.4;
  }, [photoImg, transformMatrix, targetW, targetH]);

  const getMaxScale = useCallback(() => {
    if (!photoImg) return 4;
    return Math.max(computeCoverScale(photoImg, transformMatrix) * 4, 3);
  }, [photoImg, transformMatrix, computeCoverScale]);

  const clampScale = useCallback(
    (next: number) => Math.min(Math.max(next, getMinScale()), getMaxScale()),
    [getMinScale, getMaxScale],
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!photoImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      lastPinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      lastCenterRef.current = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    } else if (pointersRef.current.size === 1) {
      lastCenterRef.current = { x: e.clientX, y: e.clientY };
      lastPinchDistRef.current = null;
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!photoImg || !pointersRef.current.has(e.pointerId)) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const canvasScaleX = targetW / Math.max(rect.width, 1);
    const canvasScaleY = targetH / Math.max(rect.height, 1);

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      const prev = lastCenterRef.current;
      if (prev) {
        const dx = (e.clientX - prev.x) * canvasScaleX;
        const dy = (e.clientY - prev.y) * canvasScaleY;
        setOffsetX((x) => x + dx);
        setOffsetY((y) => y + dy);
      }
      lastCenterRef.current = { x: e.clientX, y: e.clientY };
    } else if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };

      if (lastPinchDistRef.current && lastPinchDistRef.current > 0) {
        const ratio = dist / lastPinchDistRef.current;
        setScale((s) => clampScale(s * ratio));
      }
      if (lastCenterRef.current) {
        const dx = (center.x - lastCenterRef.current.x) * canvasScaleX;
        const dy = (center.y - lastCenterRef.current.y) * canvasScaleY;
        setOffsetX((x) => x + dx);
        setOffsetY((y) => y + dy);
      }
      lastPinchDistRef.current = dist;
      lastCenterRef.current = center;
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      lastCenterRef.current = remaining;
      lastPinchDistRef.current = null;
    } else if (pointersRef.current.size === 0) {
      lastCenterRef.current = null;
      lastPinchDistRef.current = null;
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    if (!photoImg) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.07 : 0.93;
    setScale((s) => clampScale(s * factor));
  };

  // Screen-space rotation & flip handlers (preserve zoom and pan)
  const handleRotateLeft = () => {
    if (!photoImg) return;
    setTransformMatrix((m) => multiplyMatrix(ROTATE_CCW_MATRIX, m));
  };

  const handleRotateRight = () => {
    if (!photoImg) return;
    setTransformMatrix((m) => multiplyMatrix(ROTATE_CW_MATRIX, m));
  };

  const handleFlipHorizontal = () => {
    if (!photoImg) return;
    setTransformMatrix((m) => multiplyMatrix(FLIP_H_MATRIX, m));
  };

  const handleFlipVertical = () => {
    if (!photoImg) return;
    setTransformMatrix((m) => multiplyMatrix(FLIP_V_MATRIX, m));
  };

  const handleResetOrientation = () => {
    if (!photoImg) return;
    setTransformMatrix(IDENTITY_MATRIX);
  };

  const handleResetPosition = () => {
    if (!photoImg) return;
    setScale(computeCoverScale(photoImg, transformMatrix));
    setOffsetX(0);
    setOffsetY(0);
  };

  const handleResetTransformations = () => {
    if (!photoImg) return;
    setTransformMatrix(IDENTITY_MATRIX);
    setScale(computeCoverScale(photoImg, IDENTITY_MATRIX));
    setOffsetX(0);
    setOffsetY(0);
  };

  const handleClearPhoto = () => {
    setPhotoImg(null);
    setPhotoLabel('');
    setIsSamplePhoto(false);
    setTransformMatrix(IDENTITY_MATRIX);
    setScale(1);
    setOffsetX(0);
    setOffsetY(0);
  };

  const handleDownload = async () => {
    if (downloadLockRef.current) return;
    if (!frameImg || !photoImg) {
      showToast('Upload a photo first to export your avatar.', 'error');
      return;
    }
    downloadLockRef.current = true;
    setExporting(true);
    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = targetW;
      exportCanvas.height = targetH;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      renderComposition(ctx, false);

      const blob = await new Promise<Blob | null>((resolve) =>
        exportCanvas.toBlob(resolve, 'image/png'),
      );
      if (!blob) throw new Error('Failed to export PNG');

      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `${frameSlug}-avatar.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(downloadUrl);

      const attemptId = createDownloadAttemptId();
      const updated = await recordFrameDownload(frameSlug, attemptId);
      if (updated && onStatsUpdate) {
        onStatsUpdate({
          viewCount: updated.viewCount,
          downloadCount: updated.downloadCount,
        });
      }
      showToast(`Downloaded ${frameName} avatar PNG.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
      window.setTimeout(() => {
        downloadLockRef.current = false;
      }, 600);
    }
  };

  const minS = getMinScale();
  const maxS = getMaxScale();
  const baseCover = photoImg ? computeCoverScale(photoImg, transformMatrix) : 1;
  const zoomPercent = Math.round((scale / Math.max(baseCover, 0.01)) * 100);
  const rotationDeg = getEffectiveRotationDeg(transformMatrix);
  const mirrored = isMirroredMatrix(transformMatrix);
  const orientationChanged = !isIdentityMatrix(transformMatrix);
  const hasAnyTransform =
    orientationChanged ||
    offsetX !== 0 ||
    offsetY !== 0 ||
    (photoImg ? Math.abs(scale - computeCoverScale(photoImg, IDENTITY_MATRIX)) > 0.001 : false);

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
      {/* Left/Center Canvas Stage */}
      <div className="lg:col-span-7">
        <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-4 sm:p-6">
          <div className="relative mx-auto aspect-square w-full max-w-[520px] overflow-hidden rounded-lg border border-[#3B5C92] alpha-checkerboard">
            {frameLoadError ? (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-[#C5D2E8]">
                Unable to load frame overlay image.
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleWheel}
                style={{ touchAction: 'none' }}
                className={`h-full w-full select-none ${
                  photoImg ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                }`}
              />
            )}

            {!photoImg && !frameLoadError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                <div className="pointer-events-auto rounded-lg border border-[#47689E] bg-[#0C0F14]/88 px-5 py-4 text-center backdrop-blur-sm">
                  <p className="text-sm font-semibold text-white">No photo selected</p>
                  <p className="mt-1 text-xs text-[#C5D2E8]">
                    Upload your own photo to position it inside this frame.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-md bg-white px-3.5 py-2 text-xs font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Choose Photo
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        loadPhotoFromUrl(SAMPLE_PORTRAIT_URL, 'Sample Portrait', true)
                      }
                      className="inline-flex items-center gap-2 rounded-md border border-[#47689E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172F57]"
                    >
                      Try Sample Photo
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Compact Rotation & Flipping Toolbar */}
          <div
            role="toolbar"
            aria-label="Image rotation and flip controls"
            className="mx-auto mt-4 flex max-w-[520px] flex-wrap items-center justify-between gap-2 rounded-lg border border-[#314E7E] bg-[#0C0F14]/55 p-2"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={!photoImg}
                onClick={handleRotateLeft}
                title="Rotate 90° counterclockwise"
                aria-label="Rotate Left 90 degrees"
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#172F57] px-3 text-xs font-medium text-white transition-colors hover:bg-[#203D6D] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4 text-[#91B3F5]" />
                <span className="hidden sm:inline">Rotate Left</span>
              </button>

              <button
                type="button"
                disabled={!photoImg}
                onClick={handleRotateRight}
                title="Rotate 90° clockwise"
                aria-label="Rotate Right 90 degrees"
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#172F57] px-3 text-xs font-medium text-white transition-colors hover:bg-[#203D6D] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCw className="h-4 w-4 text-[#91B3F5]" />
                <span className="hidden sm:inline">Rotate Right</span>
              </button>

              <button
                type="button"
                disabled={!photoImg}
                onClick={handleFlipHorizontal}
                title="Flip horizontally (left to right)"
                aria-label="Flip Horizontal"
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#172F57] px-3 text-xs font-medium text-white transition-colors hover:bg-[#203D6D] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FlipHorizontal2 className="h-4 w-4 text-[#91B3F5]" />
                <span className="hidden sm:inline">Flip H</span>
              </button>

              <button
                type="button"
                disabled={!photoImg}
                onClick={handleFlipVertical}
                title="Flip vertically (upside down)"
                aria-label="Flip Vertical"
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#172F57] px-3 text-xs font-medium text-white transition-colors hover:bg-[#203D6D] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FlipVertical2 className="h-4 w-4 text-[#91B3F5]" />
                <span className="hidden sm:inline">Flip V</span>
              </button>
            </div>

            <button
              type="button"
              disabled={!photoImg || !hasAnyTransform}
              onClick={handleResetTransformations}
              title="Reset rotation, flips, zoom, and position"
              aria-label="Reset Transformations"
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#203D6D] px-3 text-xs font-medium text-[#C5D2E8] transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RefreshCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="mx-auto mt-3 flex max-w-[520px] flex-wrap items-center justify-between gap-3 text-xs text-[#C5D2E8]">
            <span>
              {photoImg
                ? `Drag to reposition · Scroll or pinch to zoom${
                    orientationChanged
                      ? ` · ${rotationDeg}°${mirrored ? ' · Mirrored' : ''}`
                      : ''
                  }`
                : 'Your photo is processed locally in your browser'}
            </span>
            <span className="font-mono-tabular">
              {targetW} × {targetH} px PNG
            </span>
          </div>
        </div>
      </div>

      {/* Right Control Panel */}
      <div className="lg:col-span-5">
        <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-5 sm:p-6">
          <h2 className="text-base font-semibold text-white">Customize Your Avatar</h2>
          <p className="mt-1 text-sm text-[#C5D2E8]">
            Rotate, mirror, zoom, and position your photo underneath the frame, then export a
            full-resolution PNG.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="mt-5 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#47689E] bg-[#203D6D] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#284B84]"
            >
              <Upload className="h-4 w-4" />
              {photoImg ? 'Upload Another Photo' : 'Upload Your Photo'}
            </button>

            {!photoImg && (
              <button
                type="button"
                onClick={() => loadPhotoFromUrl(SAMPLE_PORTRAIT_URL, 'Sample Portrait', true)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-[#C5D2E8] transition-colors hover:bg-white/5 hover:text-white"
              >
                Try with Sample Portrait
              </button>
            )}
          </div>

          {photoImg && (
            <div className="mt-6 space-y-5 border-t border-white/10 pt-5">
              <div className="flex items-center justify-between text-xs text-[#C5D2E8]">
                <span className="truncate max-w-[220px]">
                  Active photo: <strong className="font-medium text-white">{photoLabel}</strong>
                  {isSamplePhoto ? ' (Preview)' : ''}
                </span>
                <button
                  type="button"
                  onClick={handleClearPhoto}
                  className="inline-flex items-center gap-1 text-[#91B3F5] hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  Clear
                </button>
              </div>

              {/* Zoom Slider */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <label htmlFor="avatar-zoom" className="font-medium text-[#C5D2E8]">
                    Zoom
                  </label>
                  <span className="font-mono-tabular text-white">{zoomPercent}%</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setScale((s) => clampScale(s * 0.9))}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#3B5C92] bg-[#203D6D] text-white hover:bg-[#284B84]"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <input
                    id="avatar-zoom"
                    type="range"
                    min={minS}
                    max={maxS}
                    step={(maxS - minS) / 100}
                    value={scale}
                    onChange={(e) => setScale(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-[#91B3F5]"
                  />
                  <button
                    type="button"
                    onClick={() => setScale((s) => clampScale(s * 1.1))}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#3B5C92] bg-[#203D6D] text-white hover:bg-[#284B84]"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Quick Positioning & Orientation Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleResetPosition}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#203D6D] px-3 py-2 text-xs font-medium text-[#C5D2E8] hover:text-white"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Fit &amp; Center
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#203D6D] px-3 py-2 text-xs font-medium text-[#C5D2E8] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Pan
                </button>
                {orientationChanged && (
                  <button
                    type="button"
                    onClick={handleResetOrientation}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#203D6D] px-3 py-2 text-xs font-medium text-[#C5D2E8] hover:text-white"
                  >
                    <RefreshCcw className="h-3.5 w-3.5" />
                    Reset Rotation
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowGrid((prev) => !prev)}
                  aria-pressed={showGrid}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                    showGrid
                      ? 'border-[#91B3F5] bg-[#91B3F5]/20 text-white'
                      : 'border-[#3B5C92] bg-[#203D6D] text-[#C5D2E8] hover:text-white'
                  }`}
                >
                  <Grid className="h-3.5 w-3.5" />
                  Center Guide
                </button>
              </div>
            </div>
          )}

          {/* Export Primary Action */}
          <div className="mt-6 border-t border-white/10 pt-5">
            <button
              type="button"
              disabled={!photoImg || !frameImg || exporting}
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#0C0F14] transition-colors hover:bg-[#EAF1FF] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-4 w-4" />
              {exporting ? 'Exporting PNG...' : 'Download Avatar'}
            </button>
            <p className="mt-2.5 text-center text-xs text-[#9BB0D4]">
              Exports as lossless {targetW} × {targetH} PNG with frame transparency preserved.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
