/** The menu on small screens is a popover, which opens without any script. A link inside it also has to close it. */
export function closeMenuOnUse() {
  const menu = document.querySelector('#menu');
  menu?.addEventListener('click', (event) => {
    if (event.target.closest('a') && menu.matches(':popover-open')) menu.hidePopover();
  });
}
