import { createContext, useContext } from "react";

// Where a popup (a select's list, a combobox's list) is put in the page. Inside an Atlas dialog
// that must be the dialog itself: the dialog is modal, so anything rendered next to it in <body>
// takes no clicks, loses the focus to the dialog's focus trap and counts as a click outside.
const PortalContainer = createContext<HTMLElement | null>(null);

export const PortalContainerProvider = PortalContainer.Provider;

/** The element popups go into, or undefined for the default (<body>). */
export const usePortalContainer = () => useContext(PortalContainer) ?? undefined;
