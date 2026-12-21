"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion, useSpring } from "motion/react";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*                                   Types                                    */
/* -------------------------------------------------------------------------- */

/** Typewriter 组件的属性 */
export interface TypewriterProps {
  /**
   * 要打字的文案
   * - 传入 `string`：单次打字
   * - 传入 `string[]`：多文案轮播，其中的空字符串会被忽略
   *
   * 内容变化时会先删掉正在显示的旧文案，再打出新文案；只改变数组引用不会重置
   */
  phrases: string | string[];
  /**
   * 打字速度（毫秒/字符）
   * @default 90
   */
  typingSpeed?: number;
  /**
   * 首个字符出现前的延迟（毫秒），常用于等待入场动画结束后再开始打字
   * @default 0
   */
  initialDelay?: number;
  /**
   * 删除速度（毫秒/字符）
   * @default 45
   */
  deletingSpeed?: number;
  /**
   * 打完一段后的停顿时长（毫秒）
   * @default 1800
   */
  pauseDuration?: number;
  /**
   * 删完一段后、开始打下一段之前的停顿时长（毫秒）
   *
   * 值为 `0` 时删除完立即开始打字，视觉上没有"清空后等一下"的节奏感；
   * 推荐 300–800 之间取值。
   * @default 500
   */
  switchInterval?: number;
  /**
   * 是否循环轮播
   * - `true`（默认）：打完最后一段后回到第一段继续
   * - `false`：打完最后一段后停止，光标保持闪烁
   * @default true
   */
  loop?: boolean;
  /**
   * 光标配置
   * - `true`（默认）：显示默认竖线闪烁光标
   * - `false`：隐藏光标
   * - `ReactNode`：渲染自定义光标元素
   * @default true
   */
  cursor?: boolean | React.ReactNode;
  /**
   * 默认光标的自定义类名，可覆盖颜色、宽度等。
   * 仅在 `cursor={true}` 时生效。
   */
  cursorClassName?: string;
  /**
   * 容器宽度弹簧动画配置，
   * 控制容器宽度跟随文本宽度变化时的弹簧物理参数
   * @default \{ stiffness: 300, damping: 30 \}
   */
  springConfig?: { stiffness?: number; damping?: number };
  /** 最外层容器类名 */
  className?: string;
  /** 文本的额外类名，可设置字号、字重等，宽度会按该样式测量 */
  textClassName?: string;
}

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

interface TypingState {
  /** 当前渲染的文案；文案列表变化后，会先把它删完再切换 */
  phrase: string;
  /** 在文案列表中的下标，已不在列表中时为 -1 */
  index: number;
  /** 已打出的字符数（按用户感知的字符计） */
  count: number;
  deleting: boolean;
}

interface GraphemeSegmenter {
  segment(text: string): Iterable<{ segment: string }>;
}

/** 按用户感知的字符拆分，避免把 emoji、组合字符拆成两半 */
function splitGraphemes(text: string): string[] {
  // 通过结构类型访问，不要求使用方的 TS lib 包含 es2022.intl
  const Segmenter = (
    Intl as unknown as {
      Segmenter?: new (
        locale?: string,
        options?: { granularity: "grapheme" },
      ) => GraphemeSegmenter;
    }
  ).Segmenter;
  if (!Segmenter) return Array.from(text);
  return Array.from(
    new Segmenter(undefined, { granularity: "grapheme" }).segment(text),
    (item) => item.segment,
  );
}

/* -------------------------------------------------------------------------- */
/*                                 Component                                  */
/* -------------------------------------------------------------------------- */

/**
 * Typewriter — 平滑打字机效果组件
 *
 * 核心特性：
 * - **弹簧宽度跟随**：通过 `useSpring` 驱动容器宽度，将离散的逐字符宽度跳变
 *   平滑化为连续弹簧曲线，外层容器（如胶囊/徽章）跟随逐帧缩放无顿挫
 * - **全文渲染 + 裁剪**：容器内始终渲染完整文案，通过 `overflow: hidden`
 *   + 弹簧宽度实现平滑的"揭开/收回"效果，删除时字符不会凭空闪现消失
 * - **text-left 锚定**：防止父级 `text-center` 继承导致文字居中偏移
 * - **减弱动态效果**：系统开启后整段文案直接显示，不逐字揭开
 *
 * @example
 * ```tsx
 * // 多文案轮播（默认）
 * <Typewriter phrases={["Hello", "World", "React"]} />
 *
 * // 单文案打字，不循环
 * <Typewriter phrases="Hello World" loop={false} />
 *
 * // 自定义速度与光标颜色
 * <Typewriter
 *   phrases={["Fast typing", "Slow deletion"]}
 *   typingSpeed={50}
 *   deletingSpeed={30}
 *   cursorClassName="bg-blue-500 w-0.5"
 * />
 *
 * // 自定义切换停顿
 * <Typewriter
 *   phrases={["Hello", "World"]}
 *   switchInterval={800}
 * />
 *
 * // 自定义光标元素
 * <Typewriter
 *   phrases={["Custom cursor"]}
 *   cursor={<span className="animate-bounce text-primary">|</span>}
 * />
 * ```
 */
export function Typewriter({
  phrases,
  typingSpeed = 90,
  initialDelay = 0,
  deletingSpeed = 45,
  pauseDuration = 1800,
  switchInterval = 500,
  loop = true,
  cursor = true,
  cursorClassName,
  springConfig,
  className,
  textClassName,
}: TypewriterProps) {
  // 以内容而非引用作为依赖：每次渲染都传入新数组时不会误触发重置
  const phrasesKey = JSON.stringify(Array.isArray(phrases) ? phrases : [phrases]);
  const safePhrases = useMemo(() => {
    // 空字符串没有可打的内容，保留它会让轮播停在原地
    const list = (JSON.parse(phrasesKey) as string[]).filter(Boolean);
    return list.length > 0 ? list : ["\u00A0"];
  }, [phrasesKey]);

  const [state, setState] = useState<TypingState>(() => ({
    phrase: safePhrases[0],
    index: 0,
    count: 0,
    deleting: false,
  }));
  const measureRef = useRef<HTMLSpanElement>(null);
  const hasStarted = useRef(false);
  const prefersReducedMotion = useReducedMotion() ?? false;

  const { phrase, index: phraseIndex, count, deleting: isDeleting } = state;
  const graphemes = useMemo(() => splitGraphemes(phrase), [phrase]);
  const displayText = graphemes.slice(0, count).join("");

  const smoothWidth = useSpring(0, {
    stiffness: springConfig?.stiffness ?? 300,
    damping: springConfig?.damping ?? 30,
  });

  // 文案内容变化：正在显示的文案仍在新列表中则原地继续，否则先删掉旧文案再打新的
  useEffect(() => {
    setState((prev) => {
      const nextIndex =
        safePhrases[prev.index] === prev.phrase
          ? prev.index
          : safePhrases.indexOf(prev.phrase);
      if (nextIndex >= 0) {
        return nextIndex === prev.index ? prev : { ...prev, index: nextIndex };
      }
      if (prev.count === 0) {
        return { phrase: safePhrases[0], index: 0, count: 0, deleting: false };
      }
      // index 为 -1，删空后前进一位正好落在新列表的第一段
      return { ...prev, index: -1, deleting: true };
    });
  }, [safePhrases]);

  // 宽度跟随已打出的文字；字体加载、断点切换等引起的尺寸变化由 ResizeObserver 补上
  useEffect(() => {
    const el = measureRef.current;
    if (!el) return;

    const syncWidth = () => {
      const width = displayText ? el.offsetWidth : 0;
      if (prefersReducedMotion) smoothWidth.jump(width);
      else smoothWidth.set(width);
    };

    syncWidth();
    const observer = new ResizeObserver(syncWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [displayText, prefersReducedMotion, smoothWidth]);

  useEffect(() => {
    const total = graphemes.length;
    const isPhraseComplete = count >= total;
    const isPhraseEmpty = count === 0;
    const isLastPhrase = phraseIndex === safePhrases.length - 1;

    // 不循环时停在最后一段；文案或 loop 变化后本 effect 会重新执行
    if (!loop && !isDeleting && isPhraseComplete && isLastPhrase) return;

    const delay = !hasStarted.current
      ? initialDelay + typingSpeed
      : isDeleting
        ? isPhraseEmpty
          ? switchInterval
          : deletingSpeed
        : isPhraseComplete
          ? pauseDuration
          : typingSpeed;

    const timeoutId = window.setTimeout(() => {
      hasStarted.current = true;
      setState((prev) => {
        if (!prev.deleting) {
          if (prev.count >= total) return { ...prev, deleting: true };
          // 减弱动态效果时整段直接出现，不逐字揭开
          return { ...prev, count: prefersReducedMotion ? total : prev.count + 1 };
        }
        if (prev.count > 0) {
          return { ...prev, count: prefersReducedMotion ? 0 : prev.count - 1 };
        }
        const nextIndex = (prev.index + 1) % safePhrases.length;
        return {
          phrase: safePhrases[nextIndex],
          index: nextIndex,
          count: 0,
          deleting: false,
        };
      });
    }, delay);

    return () => window.clearTimeout(timeoutId);
  }, [
    count,
    deletingSpeed,
    graphemes,
    initialDelay,
    isDeleting,
    loop,
    pauseDuration,
    phraseIndex,
    prefersReducedMotion,
    safePhrases,
    switchInterval,
    typingSpeed,
  ]);

  const cursorNode =
    cursor === false ? null : cursor === true ? (
      <span
        className={cn(
          "ml-0.5 shrink-0 inline-block h-[1.1em] w-px animate-pulse bg-current opacity-50 motion-reduce:animate-none",
          cursorClassName,
        )}
      />
    ) : (
      cursor
    );

  return (
    <span className={className}>
      <span className="sr-only">{phrase}</span>
      <span
        className="relative inline-flex items-center whitespace-nowrap"
        aria-hidden="true"
      >
        {/* 测量层：文字样式必须与可见文本一致，否则宽度对不上 */}
        <span className="pointer-events-none invisible absolute left-0 top-0 w-max">
          <span
            ref={measureRef}
            className={cn("inline-block whitespace-nowrap", textClassName)}
          >
            {displayText || "\u00A0"}
          </span>
        </span>
        <motion.span
          className={cn(
            "inline-block overflow-hidden whitespace-nowrap text-left",
            textClassName,
          )}
          style={{ width: smoothWidth }}
        >
          {phrase}
        </motion.span>
        {cursorNode}
      </span>
    </span>
  );
}
