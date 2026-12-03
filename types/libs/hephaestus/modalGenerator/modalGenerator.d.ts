/**
 * Shows a modal that is already in the page (an element with the class "modal"), traps the focus in it and closes it with Esc or a ".close" button.
 * @deprecated the modal of the HTMLElementGenerator days; use showDialog / showConfirm / showFormDialog (a native <dialog> in the top layer,
 *             focus handling, Esc, no inline style). Kept so pages built for it keep working.
 * @param {string} [id="myModal"]
 */
export function openModal(id?: string): void;
/**
 * Hides a modal shown with openModal and gives the focus back.
 * @deprecated see openModal: use showDialog.
 * @param {string} [id="myModal"]
 */
export function closeModal(id?: string): void;
