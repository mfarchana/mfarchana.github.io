import { yearsSince } from '../lib/years.js';

/** The page was built on some earlier day, so the number of years is counted again on the day it is read. */
export function countYears() {
  for (const element of document.querySelectorAll('[data-years-since]')) {
    const years = String(yearsSince(element.dataset.yearsSince));
    if (element.textContent !== years) element.textContent = years;
  }
}
