import type { ReactNode } from 'react';

/**
 * Every screen uses one of three widths and the same gutters, so edges and
 * headings line up from page to page (phone, tablet, laptop with side menu).
 */
const WIDTHS = {
  /** Forms: one comfortable column. */
  narrow: 'max-w-xl',
  /** Reading and settings: two columns on laptops. */
  medium: 'max-w-4xl',
  /** Lists and dashboards. */
  wide: 'max-w-6xl',
} as const;

export type PageWidth = keyof typeof WIDTHS;

/** Side padding shared by pages, the header and the home page. */
export const gutter = 'px-4 sm:px-6 lg:px-8';
export const container = (width: PageWidth) => `mx-auto w-full ${WIDTHS[width]} ${gutter}`;

export function Page({
  width = 'wide',
  title,
  subtitle,
  actions,
  children,
}: {
  width?: PageWidth;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Buttons on the right of the title (wrap under it on phones). */
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    // Bottom room on phones for the menu bar; laptops have the side menu.
    <div className={`${container(width)} pt-6 pb-28 lg:pt-8 lg:pb-12`}>
      {title !== undefined && (
        <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-h1 font-extrabold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-text-2">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}
