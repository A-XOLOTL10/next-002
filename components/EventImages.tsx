"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import type { ImageDisplay } from "@/database/event.constants"
import { cloudinaryLoader, isCloudinaryUrl } from "@/lib/image-loader"

const SLIDE_MS = 5000
const FADE_MS = 700 // matches duration-700 on the images

type Props = {
  images: string[]
  display: ImageDisplay
  title: string
  /** Controls add arrows and dots. Off on event cards, where the whole card is a link. */
  controls?: boolean
  /** Browser hint for choosing an image size. */
  sizes: string
  /** Load immediately: for the main image at the top of a page. */
  preload?: boolean
}

type Slide = { active: number; leaving: number | null }

/** Moves to another design; the one showing becomes `leaving` and fades out on top. */
const slideTo =
  (pick: (current: number) => number) =>
  (s: Slide): Slide => {
    const target = pick(s.active)
    return target === s.active ? s : { active: target, leaving: s.active }
  }

/** One fixed design, or a slider through all of an event's designs. Fills its parent. */
const EventImages = ({ images, display, title, controls = false, sizes, preload = false }: Props) => {
  const isSlider = display === "slider" && images.length > 1
  // `leaving`: the design that was just showing. It stays mounted, on top, while it fades out,
  // so the change is a crossfade even when jumping to a design that wasn't loaded yet.
  const [{ active, leaving }, setSlide] = useState<Slide>({ active: 0, leaving: null })
  const [paused, setPaused] = useState(false)
  const goTo = (pick: (current: number) => number) => setSlide(slideTo(pick))

  useEffect(() => {
    if (!isSlider || paused) return
    // Respect visitors who've asked their device to reduce motion.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    const timer = setInterval(() => setSlide(slideTo((current) => (current + 1) % images.length)), SLIDE_MS)
    return () => clearInterval(timer)
  }, [isSlider, paused, images.length])

  // Once its fade (duration-700 below) is over, the outgoing design is removed.
  useEffect(() => {
    if (leaving === null) return
    const timer = setTimeout(() => setSlide((s) => (s.leaving === leaving ? { ...s, leaving: null } : s)), FADE_MS)
    return () => clearTimeout(timer)
  }, [leaving, active])

  if (images.length === 0) {
    return <div className="bg-dark-200 text-light-200 flex-center absolute inset-0 text-sm">No image yet</div>
  }

  // `active` can be left over from the slider (e.g. the card turned static when the event ended).
  const current = isSlider ? active % images.length : 0
  // Only the showing design, the next one, and one fading out are rendered (and so downloaded).
  // Every design used to load at once, though visitors usually move on before the third.
  const next = (current + 1) % images.length
  const outgoing = isSlider && leaving !== null && leaving !== current ? leaving % images.length : null
  const shown = isSlider ? images.map((src, index) => (index === current || index === next || index === outgoing ? src : null)) : images.slice(0, 1)
  const move = (step: number) => goTo((current) => (current + step + images.length) % images.length)

  return (
    <div
      className="absolute inset-0"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {shown.map((src, index) => src && (
        <Image
          key={src}
          src={src}
          loader={isCloudinaryUrl(src) ? cloudinaryLoader : undefined}
          alt={index === 0 ? title : `${title}, design ${index + 1}`}
          fill
          sizes={sizes}
          preload={preload && index === 0}
          className={`object-cover transition-opacity duration-700 ${index === current ? "opacity-100" : "opacity-0"} ${index === outgoing ? "z-1" : ""}`}
        />
      ))}

      {isSlider && controls && (
        <>
          <button type="button" className="slider-arrow left-3" aria-label="Previous design" onClick={() => move(-1)}>&#8249;</button>
          <button type="button" className="slider-arrow right-3" aria-label="Next design" onClick={() => move(1)}>&#8250;</button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
            {images.map((src, index) => (
              <button
                key={src}
                type="button"
                aria-label={`Show design ${index + 1}`}
                aria-current={index === current}
                onClick={() => goTo(() => index)}
                className={`size-2.5 cursor-pointer rounded-full ${index === current ? "bg-primary" : "bg-white/50"}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export default EventImages
