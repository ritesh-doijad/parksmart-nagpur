/**
 * Centralized z-index scale for ParkSmart Nagpur.
 * Keeps map layers, sidebar, overlays, navbar, and modals cleanly ordered.
 */
export const Z_INDEX = Object.freeze({
  MAP: 0,
  SIDEBAR: 30,
  OVERLAY: 40,
  NAVBAR: 50,
  MODAL: 60,
  SKIP_LINK: 70,
});
