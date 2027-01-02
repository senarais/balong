"use client"
// Source: Magic UI "Number Ticker" (MIT) https://magicui.design/docs/components/number-ticker
// Text color changed from black/white to inherit the Balong palette. Accessibility fix: screen
// readers get the final value at once, and the counting digits are hidden from them. Balong
// additions: the spring can be tuned per use (the default is Magic UI's, which takes several
// seconds to creep the last cents), and with reduced motion the final value shows at once.

import { useEffect, useRef, type ComponentPropsWithoutRef } from "react"
import { useInView, useMotionValue, useReducedMotion, useSpring } from "motion/react"

import { cn } from "@/lib/utils"

interface NumberTickerProps extends ComponentPropsWithoutRef<"span"> {
  /** The value to count to. */
  value: number
  /** The value to start counting from. */
  startValue?: number
  /** The direction to count in. */
  direction?: "up" | "down"
  /** The delay before counting. */
  delay?: number
  /** The number of decimal places to show. */
  decimalPlaces?: number
  /** Spring stiffness (Magic UI default 100). */
  stiffness?: number
  /** Spring damping (Magic UI default 60; about 2 x sqrt(stiffness) settles fastest without overshoot). */
  damping?: number
}

function formatNumber(value: number, decimalPlaces: number) {
  return Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(Number(value.toFixed(decimalPlaces)))
}

export function NumberTicker({
  value,
  startValue = 0,
  direction = "up",
  delay = 0,
  className,
  decimalPlaces = 0,
  stiffness = 100,
  damping = 60,
  ...props
}: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const initialValue = direction === "down" ? value : startValue
  const motionValue = useMotionValue(initialValue)
  const springValue = useSpring(motionValue, { damping, stiffness })
  const isInView = useInView(ref, { once: true, margin: "0px" })
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    // No counting when the user asked for less motion: show where it ends.
    if (!reduceMotion) return
    const end = direction === "down" ? startValue : value
    springValue.jump(end)
    if (ref.current) ref.current.textContent = formatNumber(end, decimalPlaces)
  }, [reduceMotion, springValue, value, direction, startValue, decimalPlaces])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null

    if (isInView && !reduceMotion) {
      timer = setTimeout(() => {
        motionValue.set(direction === "down" ? startValue : value)
      }, delay * 1000)
    }

    return () => {
      if (timer !== null) {
        clearTimeout(timer)
      }
    }
  }, [motionValue, isInView, reduceMotion, delay, value, direction, startValue])

  useEffect(
    () =>
      springValue.on("change", (latest) => {
        if (ref.current) {
          ref.current.textContent = formatNumber(latest, decimalPlaces)
        }
      }),
    [springValue, decimalPlaces]
  )

  return (
    <span className={cn("inline-block tabular-nums", className)} {...props}>
      <span className="sr-only">{formatNumber(value, decimalPlaces)}</span>
      <span ref={ref} aria-hidden="true">
        {formatNumber(initialValue, decimalPlaces)}
      </span>
    </span>
  )
}
