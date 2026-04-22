/** Shared Tailwind classes for consistent B2B forms across the app. */

export const fieldLabel = "block text-sm font-medium text-slate-700";

export const fieldHelper = "text-xs text-slate-500";

export const fieldInput =
  "w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900/[0.07] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

export const fieldSelect = `${fieldInput} appearance-none`;

export const fieldTextarea = `${fieldInput} min-h-[88px] resize-y`;
