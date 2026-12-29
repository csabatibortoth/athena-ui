//initials for Athena UI: its own file, so that the menu does not load every component for it (ATH-95)
//Author: Csaba Tóth https://github.com/csabatibortoth/
//LICENCE: MIT
//Repository: https://github.com/csabatibortoth/athena-ui

// "Ada Lovelace" -> "AL", "anna" -> "AN" (letters and digits of any alphabet)
export function initialsOf(name = "") {
    const words = `${name ?? ""}`.split(/\s+/).map(w => w.match(/[\p{L}\p{N}]/gu)).filter(Boolean);
    return (words.length === 1 ? words[0].slice(0, 2) : words.slice(0, 2).map(w => w[0])).join("").toUpperCase();
}
