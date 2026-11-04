/** Typo française : espace insécable avant ; : ! ? » et après «, pour qu'aucune ligne ne commence par un signe. */
export const nbsp = (t: string) => t.replace(/ ([;:!?»])/g, " $1").replace(/« /g, "« ");
