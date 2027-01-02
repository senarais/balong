"use client"
// Source: Magic UI "Animated List" (MIT) https://magicui.design/docs/components/animated-list
// Code: github.com/magicuidesign/magicui apps/www/registry/magicui/animated-list.tsx (MIT License, (c) Magic UI).
// Changes for Balong: renders a <ul>/<li> list, shows every item at once when the visitor prefers
// reduced motion, and the newest item comes in on top (children are given oldest first).

import React, { useEffect, useMemo, useState, type ComponentPropsWithoutRef } from "react"
import { AnimatePresence, motion, useReducedMotion, type MotionProps } from "motion/react"

import { cn } from "@/lib/utils"

export function AnimatedListItem({ children }: { children: React.ReactNode }) {
  const animations: MotionProps = {
    initial: { scale: 0, opacity: 0 },
    animate: { scale: 1, opacity: 1, originY: 0 },
    exit: { scale: 0, opacity: 0 },
    transition: { type: "spring", stiffness: 350, damping: 40 },
  }

  return (
    <motion.li {...animations} layout className="mx-auto w-full">
      {children}
    </motion.li>
  )
}

export interface AnimatedListProps extends ComponentPropsWithoutRef<"ul"> {
  /** Items to reveal in sequence. */
  children: React.ReactNode
  /** The delay between each item in ms. */
  delay?: number
}

export const AnimatedList = React.memo(({ children, className, delay = 1000, ...props }: AnimatedListProps) => {
  const [index, setIndex] = useState(0)
  const reduce = useReducedMotion()
  const childrenArray = useMemo(() => React.Children.toArray(children), [children])

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | null = null

    if (index < childrenArray.length - 1) {
      timeout = setTimeout(() => {
        setIndex((prevIndex) => (prevIndex + 1) % childrenArray.length)
      }, delay)
    }

    return () => {
      if (timeout !== null) {
        clearTimeout(timeout)
      }
    }
  }, [index, delay, childrenArray.length])

  const itemsToShow = useMemo(() => {
    const shown = reduce ? childrenArray : childrenArray.slice(0, index + 1)
    return [...shown].reverse()
  }, [index, childrenArray, reduce])

  return (
    <ul className={cn(`flex flex-col items-center gap-3`, className)} {...props}>
      <AnimatePresence>
        {itemsToShow.map((item) => (
          <AnimatedListItem key={(item as React.ReactElement).key}>{item}</AnimatedListItem>
        ))}
      </AnimatePresence>
    </ul>
  )
})

AnimatedList.displayName = "AnimatedList"
