"use client";

// Puts the running pool behind the hero text. The picture takes its place when the visitor asked for less
// motion, when WebGL is missing, or when the device can't keep up.
import { useEffect, useRef, useState } from "react";
import type { PoolCoin, PoolSceneHandle } from "@/components/landing/pool-scene";
import { cn } from "@/lib/utils";

type Show = "waiting" | "pool" | "picture";

function hasWebGl(): boolean {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

export function PoolCanvas({ coins, water }: { coins: PoolCoin[]; water: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [show, setShow] = useState<Show>("waiting");

  useEffect(() => {
    let scene: PoolSceneHandle | undefined;
    let gone = false;
    const begin = async () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !hasWebGl()) {
        setShow("picture");
        return;
      }
      try {
        const [{ createPoolScene }] = await Promise.all([
          import("@/components/landing/pool-scene"),
          document.fonts.load('600 64px "Inter Variable"'),
        ]);
        if (gone || !canvas.current) return;
        scene = createPoolScene(canvas.current, {
          coins,
          water,
          onReady: () => setShow("pool"),
          onTooSlow: () => {
            scene?.dispose();
            scene = undefined;
            setShow("picture");
          },
        });
      } catch {
        if (!gone) setShow("picture");
      }
    };
    void begin();
    return () => {
      gone = true;
      scene?.dispose();
    };
  }, [coins, water]);

  const picture = (
    <picture>
      <source media="(max-aspect-ratio: 19/20)" srcSet="/landing/pool-mobile.webp" />
      <img src="/landing/pool.webp" alt="" />
    </picture>
  );
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10" data-pool={show}>
      <canvas ref={canvas} className={cn("transition-opacity duration-300", show !== "pool" && "opacity-0")} />
      {show === "picture" && picture}
      <noscript>{picture}</noscript>
    </div>
  );
}
