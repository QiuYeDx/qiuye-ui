"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  usePresence,
  useReducedMotion,
} from "motion/react";
import { ImageIcon, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { cn } from "@/lib/utils";
import { SmoothCorners } from "@/components/qiuye-ui/smooth-corners";
import { usePreventScroll } from "@/hooks/use-prevent-scroll";
import { useHoverSupport } from "@/hooks/use-hover-support";
import { useZoomPan, type ZoomPanTransform } from "@/hooks/use-zoom-pan";

const roundedClasses = {
  none: "rounded-none",
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-lg",
  xl: "rounded-xl",
  "2xl": "rounded-2xl",
  "3xl": "rounded-3xl",
  full: "rounded-full",
} as const;

type RoundedSize = keyof typeof roundedClasses;

const smoothCornerRadii: Record<RoundedSize, number> = {
  none: 0,
  sm: 2,
  md: 6,
  lg: 10,
  xl: 14,
  "2xl": 16,
  "3xl": 24,
  full: 9999,
};

interface ImageDimensions {
  src: string;
  width: number;
  height: number;
}

interface ImageSize {
  width: number;
  height: number;
}

type BaseImageProps = Omit<
  React.ComponentPropsWithoutRef<"img">,
  | "src"
  | "width"
  | "height"
  | "onDrag"
  | "onDragStart"
  | "onDragEnd"
  | "onAnimationStart"
  | "onAnimationEnd"
  | "onAnimationIteration"
  | "onAnimationStartCapture"
  | "onAnimationEndCapture"
  | "onAnimationIterationCapture"
>;

/** ImageViewer 组件的属性 */
interface ImageViewerProps extends BaseImageProps {
  /**
   * 图片源地址，支持 URL 字符串或 Blob 对象
   * - 传入 `string` 时作为 `<img>` 的 `src`
   * - 传入 `Blob` 时自动通过 `URL.createObjectURL` 创建临时 URL
   * - 未提供或为空字符串时显示占位符
   */
  src?: string | Blob;
  /**
   * 灯箱中使用的高清图地址。打开灯箱后才开始加载，加载完成前先显示 `src`；
   * 传入后灯箱图片会放大到占满可用空间，不受 `src` 自身尺寸限制
   */
  lightboxSrc?: string;
  /**
   * 图片宽高比（如 `16 / 9` 或 `"16 / 9"`），用于在加载完成前预留空间，避免页面跳动。
   * 不会裁切图片；已传入 `width` 与 `height` 时可省略
   */
  aspectRatio?: number | string;
  /** 图片宽度，作为 `<img>` 的 `width` 属性；与 `height` 一起传入时用于预留空间 */
  width?: number | string;
  /** 图片高度，作为 `<img>` 的 `height` 属性；与 `width` 一起传入时用于预留空间 */
  height?: number | string;
  /**
   * 缩略图的圆角大小
   * @default "lg"
   */
  rounded?: RoundedSize;
  /**
   * 灯箱（Lightbox）中图片的圆角大小，未设置时继承 `rounded` 的值
   */
  lightboxRounded?: RoundedSize;
  /**
   * 是否启用 Figma/iOS 风格平滑圆角。
   * 启用后会根据 `rounded` 和 `lightboxRounded` 对缩略图、骨架屏和灯箱图片做渐进增强。
   * `rounded="none"` 与 `rounded="full"` 会保留原始几何语义，不应用平滑圆角。
   * @default false
   */
  smoothCorners?: boolean;
  /**
   * 平滑圆角强度，范围 0..1。仅在 `smoothCorners` 为 true 时生效
   * @default 0.7
   */
  smoothCornerSmoothing?: number;
  /**
   * 缩略图外层容器的自定义 className
   */
  wrapperClassName?: string;
  /**
   * 灯箱中图片的自定义 className
   */
  lightboxClassName?: string;
  /**
   * 灯箱遮罩层的自定义 className
   */
  overlayClassName?: string;
  /**
   * 灯箱遮罩层是否启用背景模糊效果
   * @default false
   */
  overlayBlur?: boolean;
  /**
   * 灯箱图片距离视口边缘的最小内边距（像素），最小值为 16
   * @default 32
   */
  lightboxPadding?: number;
  /**
   * 是否启用灯箱预览功能，点击缩略图后展开全屏查看
   * @default true
   */
  enableLightbox?: boolean;
  /** 灯箱是否打开（受控）。图片加载完成后才会真正展开 */
  open?: boolean;
  /** 灯箱打开或关闭时的回调 */
  onOpenChange?: (open: boolean) => void;
  /**
   * 非灯箱模式下图片的最大高度
   * - 传入 `number` 时单位为 px
   * - 传入 `string` 时作为 CSS 值（如 `"50vh"`）
   */
  maxHeight?: number | string;
  /**
   * 非灯箱模式下图片的最大宽度
   * - 传入 `number` 时单位为 px
   * - 传入 `string` 时作为 CSS 值（如 `"300px"`）
   */
  maxWidth?: number | string;
  /**
   * 缩略图鼠标悬浮时的缩放倍数（例如 `1.05` 表示放大 5%），不设置则无悬浮效果
   */
  hoverScale?: number;
  /**
   * 悬浮动画的弹性系数（0–1），仅在设置 `hoverScale` 时生效
   * @default 0.25
   */
  hoverBounce?: number;
  /**
   * 悬浮动画的时长（秒），仅在设置 `hoverScale` 时生效
   * @default 0.65
   */
  hoverDuration?: number;
  /**
   * 是否允许用户选中/复制/拖拽图片
   *
   * 设为 `false` 时会禁用浏览器原生选中，防止长按等交互触发意外效果
   * @default false
   */
  selectable?: boolean;
  /**
   * 界面文案（用于国际化），未传入的字段使用 `DEFAULT_IMAGE_VIEWER_LABELS`
   */
  labels?: Partial<ImageViewerLabels>;
}

/** ImageViewer 的界面文案 */
export interface ImageViewerLabels {
  /** 未提供图片地址时的占位文案，参数为图片的 `alt` */
  emptySource: (alt: string | undefined) => string;
  /** 图片加载失败时的提示 */
  loadError: string;
  /** 灯箱对话框的无障碍标签，参数为图片的 `alt` */
  lightbox: (alt: string | undefined) => string;
  /** 缩略图按钮的无障碍标签，参数为图片的 `alt` */
  open: (alt: string | undefined) => string;
  /** 灯箱关闭按钮 */
  close: string;
}

/** ImageViewer 默认界面文案 */
export const DEFAULT_IMAGE_VIEWER_LABELS: ImageViewerLabels = {
  emptySource: (alt) => (alt ? `图片占位: ${alt}` : "图片链接为空"),
  loadError: "图片加载失败",
  lightbox: (alt) => (alt ? `查看图片：${alt}` : "查看图片"),
  open: (alt) => (alt ? `查看大图：${alt}` : "查看大图"),
  close: "关闭",
};

const DEFAULT_PADDING = 32;
const MAX_LIGHTBOX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
/** 下滑关闭过程中，遮罩最多变淡的比例 */
const DISMISS_OVERLAY_FADE = 0.7;
const MORPH_TRANSITION: {
  duration: number;
  ease: [number, number, number, number];
} = { duration: 0.45, ease: [0.4, 0, 0.1, 1] };
const FADE_DURATION = 0.2;

const formatSize = (value: number | string | undefined): string | undefined => {
  if (value === undefined) return undefined;
  return typeof value === "number" ? `${value}px` : value;
};

const canUseSmoothCorners = (rounded: RoundedSize) =>
  rounded !== "none" && rounded !== "full";

const getLightboxImageSize = (
  dimensions: ImageDimensions,
  padding: number,
  allowUpscale: boolean
): ImageSize => {
  const maxWidth = Math.max(1, window.innerWidth - padding * 2);
  const maxHeight = Math.max(1, window.innerHeight - padding * 2);
  const fitScale = Math.min(
    maxWidth / dimensions.width,
    maxHeight / dimensions.height
  );
  const scale = allowUpscale ? fitScale : Math.min(1, fitScale);

  return {
    width: Math.round(dimensions.width * scale),
    height: Math.round(dimensions.height * scale),
  };
};

/** 灯箱图片与缩略图重合时的状态 */
interface ThumbnailMorph {
  transform: ZoomPanTransform;
  /** 缩略图被 object-cover 裁掉的部分，单位是灯箱图片自身的像素 */
  insetX: number;
  insetY: number;
  /** 缩略图圆角换算到灯箱图片上的大小 */
  radius: number;
}

const readRadius = (element: Element) =>
  parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;

/** 计算灯箱图片移动到缩略图位置所需的变换；缩略图不可见时返回 null */
const measureThumbnailMorph = (
  thumbnail: HTMLElement | null,
  size: ImageSize
): ThumbnailMorph | null => {
  const rect = thumbnail?.getBoundingClientRect();
  if (!thumbnail || !rect || rect.width < 1 || rect.height < 1) return null;
  const scale = Math.max(rect.width / size.width, rect.height / size.height);
  return {
    transform: {
      x: rect.left + rect.width / 2 - window.innerWidth / 2,
      y: rect.top + rect.height / 2 - window.innerHeight / 2,
      scale,
    },
    insetX: Math.max(0, (size.width - rect.width / scale) / 2),
    insetY: Math.max(0, (size.height - rect.height / scale) / 2),
    radius: readRadius(thumbnail) / scale,
  };
};

/** 空格键需要留给灯箱内的按钮，不能被滚动拦截吞掉 */
const ignoreButtonTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest("button") !== null;

type ReserveVars = React.CSSProperties &
  Partial<Record<"--image-viewer-width" | "--image-viewer-ratio", string>>;

/**
 * 加载完成前的占位尺寸。通过类名而不是行内样式给出，
 * 这样用户在 `className` 中写的宽高会经由 tailwind-merge 覆盖占位尺寸
 */
const getReservedSize = (
  aspectRatio: number | string | undefined,
  width: number | string | undefined,
  height: number | string | undefined
): { className: string; style: ReserveVars } => {
  const pixelWidth = Number(width);
  const pixelHeight = Number(height);
  const ratio =
    aspectRatio ??
    (pixelWidth > 0 && pixelHeight > 0
      ? `${pixelWidth} / ${pixelHeight}`
      : undefined);
  return {
    className: cn(
      "w-[var(--image-viewer-width)]",
      ratio === undefined
        ? "aspect-video max-h-80"
        : "aspect-[var(--image-viewer-ratio)]"
    ),
    style: {
      "--image-viewer-width":
        pixelWidth > 0 ? `${pixelWidth}px` : String(width ?? "100%"),
      ...(ratio !== undefined && { "--image-viewer-ratio": String(ratio) }),
    },
  };
};

interface ImageLightboxProps {
  src: string;
  highResSrc?: string;
  alt?: string;
  title?: string;
  thumbnailRef: React.RefObject<HTMLImageElement | null>;
  dimensions: ImageDimensions;
  padding: number;
  roundedClassName: string;
  smoothCornerRadius: number;
  smoothCornerSmoothing: number;
  smoothCornersDisabled: boolean;
  imageClassName?: string;
  overlayClassName?: string;
  overlayBlur: boolean;
  selectable: boolean;
  labels: ImageViewerLabels;
  onClose: () => void;
}

/** 灯箱内容。每次打开都重新挂载，缩放与位移状态随之归零 */
function ImageLightbox({
  src,
  highResSrc,
  alt,
  title,
  thumbnailRef,
  dimensions,
  padding,
  roundedClassName,
  smoothCornerRadius,
  smoothCornerSmoothing,
  smoothCornersDisabled,
  imageClassName,
  overlayClassName,
  overlayBlur,
  selectable,
  labels,
  onClose,
}: ImageLightboxProps) {
  const [isPresent, safeToRemove] = usePresence();
  const reduceMotion = useReducedMotion() ?? false;
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const overlayOpacity = useMotionValue(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [highResReady, setHighResReady] = useState(false);
  const allowUpscale = Boolean(highResSrc);
  const [size, setSize] = useState(() =>
    getLightboxImageSize(dimensions, padding, allowUpscale)
  );
  // 入场从缩略图所在位置开始；减弱动态效果或缩略图不可见时改为淡入
  const [initialMorph] = useState(() =>
    reduceMotion ? null : measureThumbnailMorph(thumbnailRef.current, size)
  );
  const morphRef = useRef<ThumbnailMorph | null>(initialMorph);
  // 1 表示与缩略图重合，0 表示灯箱中的正常状态
  const morphProgress = useMotionValue(initialMorph ? 1 : 0);
  const baseRadiusRef = useRef(0);

  const { x, y, scale, dismissProgress, animateTo, handleKey } = useZoomPan({
    surfaceRef,
    contentRef: imageRef,
    enabled: isPresent,
    initialTransform: initialMorph?.transform,
    maxScale: MAX_LIGHTBOX_SCALE,
    doubleTapScale: DOUBLE_TAP_SCALE,
    onTap: onClose,
    onSwipeDismiss: onClose,
  });

  // 裁切与圆角随进度在缩略图和灯箱之间过渡，直接写样式以免逐帧渲染
  const applyMorph = useCallback((progress: number) => {
    const image = imageRef.current;
    const morph = morphRef.current;
    if (!image || !morph) return;
    if (progress <= 0) {
      image.style.removeProperty("border-radius");
      image.style.removeProperty("clip-path");
      return;
    }
    const base = baseRadiusRef.current;
    const radius = base + (morph.radius - base) * progress;
    image.style.borderRadius = `${radius}px`;
    if (morph.insetX > 0.5 || morph.insetY > 0.5) {
      image.style.clipPath = `inset(${morph.insetY * progress}px ${morph.insetX * progress}px round ${radius}px)`;
    }
  }, []);

  useLayoutEffect(() => {
    if (imageRef.current) baseRadiusRef.current = readRadius(imageRef.current);
    applyMorph(morphProgress.get());
  }, [applyMorph, morphProgress]);

  useMotionValueEvent(morphProgress, "change", applyMorph);

  // 退场途中父组件重新渲染会产生新的 safeToRemove，用 ref 读取以免动画重新开始
  const latestRef = useRef({ size, safeToRemove });
  useEffect(() => {
    latestRef.current = { size, safeToRemove };
  });

  useEffect(() => {
    setIsExpanded(true);
  }, []);

  // 入场与退场。退场从当前的缩放、位移直接回到缩略图，可以随时被重新打开打断
  useEffect(() => {
    if (isPresent) {
      // 退场途中被重新打开时 Radix 不会再次自动聚焦
      surfaceRef.current?.focus({ preventScroll: true });
      void animateTo({ x: 0, y: 0, scale: 1 }, MORPH_TRANSITION);
      const morphing = animate(morphProgress, 0, MORPH_TRANSITION);
      return () => morphing.stop();
    }

    const morph = reduceMotion
      ? null
      : measureThumbnailMorph(thumbnailRef.current, latestRef.current.size);
    // 没有可以返回的位置时，由图片自身的 exit 淡出并负责卸载
    if (!morph) {
      latestRef.current.safeToRemove?.();
      return;
    }
    let cancelled = false;
    morphRef.current = morph;
    const morphing = animate(morphProgress, 1, MORPH_TRANSITION);
    void animateTo(morph.transform, MORPH_TRANSITION).then(() => {
      if (!cancelled) latestRef.current.safeToRemove?.();
    });
    return () => {
      cancelled = true;
      morphing.stop();
    };
  }, [
    animateTo,
    isPresent,
    morphProgress,
    reduceMotion,
    thumbnailRef,
  ]);

  usePreventScroll({ enabled: isPresent, ignoreTarget: ignoreButtonTarget });

  useEffect(() => {
    const updateSize = () =>
      setSize(getLightboxImageSize(dimensions, padding, allowUpscale));
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, [allowUpscale, dimensions, padding]);

  // 高清图先在后台解码，完成后再替换，避免替换瞬间出现空白
  useEffect(() => {
    if (!highResSrc) return;
    let cancelled = false;
    const image = new Image();
    image.src = highResSrc;
    image
      .decode()
      .then(() => {
        if (!cancelled) setHighResReady(true);
      })
      .catch(() => {
        // 高清图加载失败时继续显示原图
      });
    return () => {
      cancelled = true;
      setHighResReady(false);
    };
  }, [highResSrc]);

  useMotionValueEvent(scale, "change", (latest) => {
    setIsZoomed(latest > 1.001);
  });

  useMotionValueEvent(dismissProgress, "change", (latest) => {
    // 退场时遮罩由 exit 动画接管
    if (isPresent) overlayOpacity.set(1 - latest * DISMISS_OVERLAY_FADE);
  });

  return (
    <Dialog.Content
      asChild
      forceMount
      aria-describedby={undefined}
      onOpenAutoFocus={(event) => {
        // 聚焦灯箱本身，不突出关闭按钮，按 Tab 仍会先到达它
        event.preventDefault();
        surfaceRef.current?.focus({ preventScroll: true });
      }}
      // 焦点由 ImageViewer 在关闭时立即交还给缩略图
      onCloseAutoFocus={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (handleKey(event)) event.preventDefault();
      }}
    >
      <motion.div
        ref={surfaceRef}
        className={cn(
          // Radix 弹窗会给 body 设置 pointer-events: none，这里需要显式恢复
          "pointer-events-auto fixed inset-0 z-50 touch-none select-none overflow-hidden outline-none",
          isZoomed
            ? "cursor-grab data-dragging:cursor-grabbing"
            : "cursor-zoom-out"
        )}
        onClick={(event) => event.stopPropagation()}
      >
        <Dialog.Title className="sr-only">{labels.lightbox(alt)}</Dialog.Title>
        <motion.div
          aria-hidden
          className={cn(
            "absolute inset-0 bg-black/60 dark:bg-black/70",
            overlayBlur && "backdrop-blur-sm",
            overlayClassName
          )}
          style={{ opacity: overlayOpacity }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        />

        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div
            style={{ x, y, scale }}
            initial={{ opacity: initialMorph ? 1 : 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: reduceMotion || !initialMorph ? 0 : 1 }}
            transition={{ duration: FADE_DURATION }}
          >
            <SmoothCorners
              asChild
              radius={smoothCornerRadius}
              smoothing={smoothCornerSmoothing}
              disabled={smoothCornersDisabled}
            >
              <img
                ref={imageRef}
                src={highResSrc && highResReady ? highResSrc : src}
                alt={alt || ""}
                title={title}
                width={size.width}
                height={size.height}
                draggable={selectable}
                className={cn(
                  "block max-w-none object-contain shadow-2xl",
                  !selectable && "select-none",
                  roundedClassName,
                  imageClassName
                )}
                style={{
                  // 与缩略图重合时不带阴影，避免首尾出现跳变
                  boxShadow: isPresent && isExpanded ? undefined : "none",
                  transition: "box-shadow 0.3s ease-out",
                  ...(!selectable && { WebkitTouchCallout: "none" }),
                }}
                loading="eager"
              />
            </SmoothCorners>
          </motion.div>
        </div>

        <motion.div
          className="absolute top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: FADE_DURATION, ease: "easeOut" }}
        >
          <Dialog.Close
            aria-label={labels.close}
            className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white/90 outline-none transition-colors hover:bg-black/65 hover:text-white focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <X aria-hidden className="size-5" />
          </Dialog.Close>
        </motion.div>
      </motion.div>
    </Dialog.Content>
  );
}

/**
 * ImageViewer — 图片查看器组件
 *
 * 提供带灯箱（Lightbox）预览的图片展示，支持：
 * - 点击缩略图打开全屏灯箱，图片从缩略图位置展开，关闭时原路返回
 * - 灯箱内滚轮、触控板捏合、双指捏合与双击缩放，放大后可拖动，越界回弹
 * - 触屏下滑关闭；键盘 `+` / `-` / `0` / 方向键操作，`Esc` 关闭
 * - 缩略图悬浮缩放动效（可选）
 * - 图片加载骨架屏、加载失败占位符
 * - 支持 `string` URL 或 `Blob` 作为图片源
 *
 * 组件自身不带外边距，需要间距时通过 `wrapperClassName` 设置。
 *
 * @example
 * ```tsx
 * // 基本用法：提供宽高（或 aspectRatio），加载时不会引起页面跳动
 * <ImageViewer src="/photo.jpg" alt="示例图片" width={1200} height={800} />
 *
 * // 缩略图与高清图分离
 * <ImageViewer src="/photo-small.jpg" lightboxSrc="/photo.jpg" alt="示例图片" />
 *
 * // 禁用灯箱 + 限制最大尺寸
 * <ImageViewer src="/photo.jpg" enableLightbox={false} maxHeight={300} maxWidth="50%" />
 *
 * // 悬浮缩放 + 自定义灯箱圆角 + 平滑圆角
 * <ImageViewer
 *   src="/photo.jpg"
 *   rounded="2xl"
 *   lightboxRounded="2xl"
 *   smoothCorners
 *   hoverScale={1.03}
 *   overlayBlur
 * />
 * ```
 */
export function ImageViewer({
  src,
  lightboxSrc,
  alt,
  title,
  aspectRatio,
  width,
  height,
  rounded = "lg",
  lightboxRounded,
  smoothCorners = false,
  smoothCornerSmoothing = 0.7,
  wrapperClassName,
  className,
  lightboxClassName,
  overlayClassName,
  overlayBlur = false,
  lightboxPadding = DEFAULT_PADDING,
  enableLightbox = true,
  open: openProp,
  onOpenChange,
  maxHeight,
  maxWidth,
  hoverScale,
  hoverBounce,
  hoverDuration = 0.65,
  selectable = false,
  labels: labelsProp,
  loading = "lazy",
  style,
  onLoad,
  onError,
  ...props
}: ImageViewerProps) {
  const labels = { ...DEFAULT_IMAGE_VIEWER_LABELS, ...labelsProp };
  const [imageError, setImageError] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const [skeletonVisible, setSkeletonVisible] = useState(true);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [imageDimensions, setImageDimensions] =
    useState<ImageDimensions | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  // 灯箱从打开到退场结束期间隐藏缩略图，画面中始终只有一张图
  const [thumbnailHidden, setThumbnailHidden] = useState(false);
  const canHover = useHoverSupport();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (src instanceof Blob) {
      const url = URL.createObjectURL(src);
      setBlobUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    }
    setBlobUrl(null);
  }, [src]);

  const resolvedSrc = typeof src === "string" ? src : blobUrl || undefined;
  const hasSource =
    typeof src === "string" ? src.trim().length > 0 : src instanceof Blob;
  const currentImageDimensions =
    imageDimensions?.src === resolvedSrc ? imageDimensions : null;
  const paddingValue = Math.max(16, lightboxPadding);

  useEffect(() => {
    if (!resolvedSrc) return;
    setImageLoading(true);
    setSkeletonVisible(true);
    setImageError(false);
    setImageDimensions(null);

    // 图片可能在水合之前就已加载完成，此时不会再触发 onLoad / onError
    const image = imageRef.current;
    if (!image?.complete) return;
    setImageLoading(false);
    if (image.naturalWidth === 0) {
      setImageError(true);
    } else {
      setImageDimensions({
        src: resolvedSrc,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    }
  }, [resolvedSrc]);

  const canPreview =
    enableLightbox && !imageError && currentImageDimensions !== null;
  const isOpen = (openProp ?? uncontrolledOpen) && canPreview;

  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange, openProp]
  );
  const closeLightbox = useCallback(() => setOpen(false), [setOpen]);

  // 关闭后立即交还焦点，不等退场动画结束
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (isOpen) setThumbnailHidden(true);
    if (wasOpenRef.current && !isOpen) {
      triggerRef.current?.focus({ preventScroll: true });
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  const shouldSmoothInlineCorners =
    smoothCorners && canUseSmoothCorners(rounded);
  const inlineSmoothCornerRadius = smoothCornerRadii[rounded];
  const inlineRoundedClass = roundedClasses[rounded];

  if (!hasSource) {
    return (
      <SmoothCorners
        asChild
        radius={inlineSmoothCornerRadius}
        smoothing={smoothCornerSmoothing}
        disabled={!shouldSmoothInlineCorners}
      >
        <span
          className={cn(
            "inline-block w-full border border-dashed border-muted-foreground/30 bg-muted/20 p-4 text-center text-sm text-muted-foreground",
            inlineRoundedClass,
            wrapperClassName
          )}
        >
          {labels.emptySource(alt)}
        </span>
      </SmoothCorners>
    );
  }

  if (imageError && resolvedSrc) {
    return (
      <SmoothCorners
        asChild
        radius={inlineSmoothCornerRadius}
        smoothing={smoothCornerSmoothing}
        disabled={!shouldSmoothInlineCorners}
      >
        <span
          className={cn(
            "inline-flex w-full flex-col items-center justify-center border border-muted-foreground/20 bg-muted/10 p-8 text-center",
            inlineRoundedClass,
            wrapperClassName
          )}
        >
          <ImageIcon className="mb-3 h-12 w-12 text-muted-foreground/40" />
          <span className="mb-1 block text-sm font-medium text-muted-foreground/70">
            {labels.loadError}
          </span>
          {alt && (
            <span className="block text-xs text-muted-foreground/50">
              {alt}
            </span>
          )}
          <span className="mt-2 block max-w-full font-mono text-xs break-all text-muted-foreground/40">
            {resolvedSrc}
          </span>
        </span>
      </SmoothCorners>
    );
  }

  const resolvedLightboxRounded = lightboxRounded ?? rounded;
  const reserved = getReservedSize(aspectRatio, width, height);
  const sizeStyle: React.CSSProperties = {
    maxHeight: formatSize(maxHeight),
    maxWidth: formatSize(maxWidth),
    ...(style?.width !== undefined && { width: style.width }),
    ...(style?.height !== undefined && { height: style.height }),
  };

  const frameClassName = cn(
    "relative inline-block max-w-full text-left align-top",
    // 占位尺寸使用百分比宽度，外层必须先占满可用宽度
    imageLoading && "w-full",
    inlineRoundedClass
  );
  const hoverMotion = {
    whileHover:
      canHover && hoverScale != null
        ? {
            scale: hoverScale,
            transition: {
              type: "spring" as const,
              bounce: hoverBounce ?? 0.25,
              duration: hoverDuration,
            },
          }
        : undefined,
    transition:
      hoverScale != null
        ? {
            type: "spring" as const,
            bounce: hoverBounce ?? 0.25,
            duration: hoverDuration,
          }
        : undefined,
  };

  const inlineContent = (
    <>
      {skeletonVisible && (
        <SmoothCorners
          asChild
          radius={inlineSmoothCornerRadius}
          smoothing={smoothCornerSmoothing}
          disabled={!shouldSmoothInlineCorners}
        >
          <motion.span
            aria-hidden
            initial={false}
            animate={{ opacity: imageLoading ? 1 : 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            onAnimationComplete={() => {
              if (!imageLoading) setSkeletonVisible(false);
            }}
            className={cn(
              "block max-w-full",
              imageLoading && reserved.className,
              inlineRoundedClass,
              className,
              // 加载中与图片使用同一套尺寸；加载完成后贴合图片的实际大小
              "pointer-events-none absolute top-0 left-0 z-1 overflow-hidden",
              !imageLoading && "h-full w-full"
            )}
            style={
              imageLoading ? { ...reserved.style, ...sizeStyle } : undefined
            }
          >
            <span className="block h-full w-full animate-pulse bg-accent motion-reduce:animate-none" />
          </motion.span>
        </SmoothCorners>
      )}
      {resolvedSrc ? (
        <SmoothCorners
          asChild
          radius={inlineSmoothCornerRadius}
          smoothing={smoothCornerSmoothing}
          disabled={!shouldSmoothInlineCorners}
        >
          <img
            ref={imageRef}
            src={resolvedSrc}
            alt={alt || ""}
            title={title}
            width={width}
            height={height}
            draggable={selectable}
            className={cn(
              // 同时限制宽高时保持图片比例，不拉伸变形
              "block h-auto max-w-full object-cover",
              imageLoading && reserved.className,
              !selectable && "select-none",
              inlineRoundedClass,
              className
            )}
            style={{
              ...(imageLoading && reserved.style),
              ...sizeStyle,
              opacity: imageLoading || isOpen || thumbnailHidden ? 0 : 1,
              filter: imageLoading ? "blur(6px)" : "none",
              // 只用于加载完成时的淡入，灯箱开关时需要立即隐藏或显示
              transition: skeletonVisible
                ? "opacity 0.4s ease-out, filter 0.4s ease-out"
                : undefined,
              ...(!selectable && { WebkitTouchCallout: "none" }),
              ...style,
            }}
            loading={loading}
            onLoad={(event) => {
              setImageDimensions({
                src: resolvedSrc,
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              });
              setImageLoading(false);
              onLoad?.(event);
            }}
            onError={(event) => {
              setImageError(true);
              setImageLoading(false);
              setImageDimensions(null);
              onError?.(event);
            }}
            {...props}
          />
        </SmoothCorners>
      ) : (
        // Blob 地址生成之前的占位，尺寸与加载中的图片一致
        <span
          className={cn("block max-w-full", reserved.className, className)}
          style={{ ...reserved.style, ...sizeStyle }}
        />
      )}
    </>
  );

  return (
    <MotionConfig reducedMotion="user">
      <span className={cn("inline-block w-full", wrapperClassName)}>
        <SmoothCorners
          asChild
          radius={inlineSmoothCornerRadius}
          smoothing={smoothCornerSmoothing}
          disabled={!shouldSmoothInlineCorners}
        >
          {enableLightbox ? (
            <motion.button
              ref={triggerRef}
              type="button"
              aria-label={labels.open(alt)}
              aria-haspopup="dialog"
              aria-disabled={!canPreview || undefined}
              className={cn(
                "group bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                frameClassName,
                canPreview ? "cursor-zoom-in" : "cursor-default"
              )}
              {...hoverMotion}
              whileTap={
                hoverScale != null
                  ? {
                      scale: 0.97,
                      transition: {
                        type: "spring",
                        bounce: 0,
                        duration: hoverDuration * 0.5,
                      },
                    }
                  : undefined
              }
              onClick={() => {
                if (canPreview) setOpen(true);
              }}
            >
              {inlineContent}
            </motion.button>
          ) : (
            <motion.span
              className={cn("group", frameClassName)}
              {...hoverMotion}
            >
              {inlineContent}
            </motion.span>
          )}
        </SmoothCorners>
      </span>

      {mounted &&
        createPortal(
          // 使用 Radix Dialog 处理焦点范围与 Esc，嵌套在其他弹窗中时只关闭最上层
          <Dialog.Root open={isOpen} onOpenChange={setOpen}>
            <AnimatePresence onExitComplete={() => setThumbnailHidden(false)}>
              {isOpen && resolvedSrc && currentImageDimensions && (
                <ImageLightbox
                  key="lightbox"
                  src={resolvedSrc}
                  highResSrc={lightboxSrc}
                  alt={alt}
                  title={title}
                  thumbnailRef={imageRef}
                  dimensions={currentImageDimensions}
                  padding={paddingValue}
                  roundedClassName={roundedClasses[resolvedLightboxRounded]}
                  smoothCornerRadius={
                    smoothCornerRadii[resolvedLightboxRounded]
                  }
                  smoothCornerSmoothing={smoothCornerSmoothing}
                  smoothCornersDisabled={
                    !smoothCorners ||
                    !canUseSmoothCorners(resolvedLightboxRounded)
                  }
                  imageClassName={lightboxClassName}
                  overlayClassName={overlayClassName}
                  overlayBlur={overlayBlur}
                  selectable={selectable}
                  labels={labels}
                  onClose={closeLightbox}
                />
              )}
            </AnimatePresence>
          </Dialog.Root>,
          document.body
        )}
    </MotionConfig>
  );
}
