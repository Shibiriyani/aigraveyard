"use client";

/**
 * Page transitions with the browser's View Transitions API.
 * The old page cross-fades out, the new one rises in, and elements that share a view-transition-name
 * (the arch logo and the wordmark) glide from one page's position to the other's.
 * Browsers without the API, and visitors who prefer reduced motion, get a normal navigation.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ComponentProps, type MouseEvent } from "react";

let finish: (() => void) | null = null;

/** Mounted once in the root layout: completes a pending transition when the new route has rendered. */
export function TransitionResolver() {
  const path = usePathname();
  useEffect(() => {
    finish?.();
    finish = null;
  }, [path]);
  return null;
}

type Props = ComponentProps<typeof Link> & { href: string };

export function TransitionLink({ href, onClick, ...rest }: Props) {
  const router = useRouter();
  const path = usePathname();

  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => unknown };
    if (!doc.startViewTransition || href === path || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    doc.startViewTransition(() => new Promise<void>((resolve) => {
      finish = resolve;
      setTimeout(resolve, 1500); // never hold the page if the route is slow
      router.push(href);
    }));
  };

  return <Link href={href} onClick={handle} {...rest} />;
}
