"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";

// Distance moved before choosing between a horizontal swipe and a vertical scroll.
const DECIDE_DISTANCE = 10;
// Width of the delete button a short swipe leaves the card open on.
const ACTION_WIDTH = 80;
// Share of the width past which releasing the swipe deletes without the button.
const DELETE_RATIO = 0.4;
// Matches duration-200 below: the card slides out before it is removed.
const SLIDE_OUT_MS = 200;

type Gesture = {
  pointerId: number;
  x: number;
  y: number;
  // Offset when the gesture started: -ACTION_WIDTH if the card was open.
  base: number;
  swiping: boolean;
};

// Only one card is open at a time: opening one closes the other.
let closeOpenCard: (() => void) | null = null;

interface Props {
  deleteLabel: string;
  onDelete: () => void;
  children: React.ReactNode;
}

// Swipe left to delete. A short swipe leaves the card open on a delete button, a long one
// deletes right away. Vertical moves are left to the browser (touch-action: pan-y), so the
// list still scrolls.
export function SwipeToDelete({ deleteLabel, onDelete, children }: Props) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<Gesture | null>(null);
  // Set by a swipe, or a tap that closes the card, so the click that follows does not
  // toggle the item.
  const swallowClick = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const deleting = useRef(false);

  // Stable across renders, so it can be compared with closeOpenCard.
  const [close] = useState(() => () => setOffset(0));

  // Forget this card as the open one when it unmounts.
  useEffect(
    () => () => {
      if (closeOpenCard === close) closeOpenCard = null;
    },
    [close],
  );

  // While open, a press anywhere else closes the card. The press still does what it does:
  // only this card's state changes.
  const open = offset === -ACTION_WIDTH;
  useEffect(() => {
    if (!open) return;
    const onPressOutside = (e: PointerEvent) => {
      if (containerRef.current?.contains(e.target as Node)) return;
      if (closeOpenCard === close) closeOpenCard = null;
      close();
    };
    document.addEventListener("pointerdown", onPressOutside, true);
    return () =>
      document.removeEventListener("pointerdown", onPressOutside, true);
  }, [open, close]);

  const settle = (next: number) => {
    setOffset(next);
    if (next === 0) {
      if (closeOpenCard === close) closeOpenCard = null;
    } else if (closeOpenCard !== close) {
      closeOpenCard?.();
      closeOpenCard = close;
    }
  };

  const slideOutAndDelete = () => {
    if (deleting.current) return;
    deleting.current = true;
    if (closeOpenCard === close) closeOpenCard = null;
    setOffset(-(containerRef.current?.offsetWidth ?? 0));
    setTimeout(onDelete, SLIDE_OUT_MS);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || deleting.current) return;
    gesture.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      base: offset,
      swiping: false,
    };
    swallowClick.current = false;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.swiping) {
      if (Math.abs(dx) < DECIDE_DISTANCE && Math.abs(dy) < DECIDE_DISTANCE)
        return;
      // A vertical move is a scroll. A move to the right only means something on an open
      // card, to close it.
      if (Math.abs(dy) >= Math.abs(dx) || (dx > 0 && g.base === 0)) {
        gesture.current = null;
        return;
      }
      g.swiping = true;
      swallowClick.current = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setOffset(Math.min(0, g.base + dx));
  };

  const onPointerUp = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (!g.swiping) {
      // A tap on an open card closes it instead of toggling the item.
      if (g.base !== 0) {
        swallowClick.current = true;
        settle(0);
      }
      return;
    }
    setDragging(false);
    const width = containerRef.current?.offsetWidth ?? 0;
    if (width > 0 && -offset > width * DELETE_RATIO) slideOutAndDelete();
    else settle(-offset > ACTION_WIDTH / 2 ? -ACTION_WIDTH : 0);
  };

  const onPointerCancel = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g?.swiping) return;
    setDragging(false);
    settle(g.base);
  };

  return (
    <div ref={containerRef} className="relative overflow-hidden rounded-xl">
      {offset !== 0 && (
        <div className="absolute inset-0 flex justify-end bg-red-500">
          <button
            type="button"
            onClick={slideOutAndDelete}
            aria-label={deleteLabel}
            className="flex h-full items-center justify-center text-white active:bg-red-600"
            style={{ width: ACTION_WIDTH }}
          >
            <Trash2 className="h-5 w-5" />
          </button>
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClickCapture={(e) => {
          if (!swallowClick.current) return;
          swallowClick.current = false;
          e.stopPropagation();
          e.preventDefault();
        }}
        style={{ transform: `translateX(${offset}px)` }}
        className={`relative touch-pan-y ${
          dragging
            ? "select-none"
            : "transition-transform duration-200 motion-reduce:transition-none"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
