/* ==========================================================================
   utils/categories.js — Event categories (edit them only here)
   --------------------------------------------------------------------------
   Used by the server (validation, suggestions) and sent to the browser in
   /js/courses.js (category row, cover art, the Create-event form).
   `colors` are the two gradient colours of the generated cover picture;
   `icon` is the name of an icon in public/js/ui.js.
   ========================================================================== */

export const CATEGORIES = [
  { id: "academic",   name: "Academic",            icon: "book",      colors: ["#2453ff", "#0b1b4d"] },
  { id: "tech",       name: "Tech & Innovation",   icon: "cpu",       colors: ["#0ea5e9", "#1d45d6"] },
  { id: "leadership", name: "Leadership",          icon: "flag",      colors: ["#1433b8", "#5b21b6"] },
  { id: "arts",       name: "Arts & Culture",      icon: "palette",   colors: ["#db2777", "#6d28d9"] },
  { id: "sports",     name: "Sports & Esports",    icon: "trophy",    colors: ["#059669", "#0e7490"] },
  { id: "health",     name: "Health & Wellness",   icon: "heart",     colors: ["#0d9488", "#2563eb"] },
  { id: "community",  name: "Community Service",   icon: "hands",     colors: ["#ea580c", "#be123c"] },
  { id: "faith",      name: "Faith & Reflection",  icon: "sparkle",   colors: ["#4f46e5", "#7c3aed"] },
  { id: "career",     name: "Career & Business",   icon: "briefcase", colors: ["#1e293b", "#1d45d6"] },
  { id: "social",     name: "Social & Fun",        icon: "music",     colors: ["#f97316", "#e11d48"] },
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const DEFAULT_CATEGORY = "academic";

export const categoryName = (id) => CATEGORIES.find((c) => c.id === id)?.name ?? "Academic";
