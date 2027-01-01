// What the iPhone's script (script.ts), the page of the Raynlens site about it (../screens/Phone.tsx) and the server that gives the script
// out (server/src/web.ts phoneScript) have in common.

/** To raise with each change of the script: the page then says there is a new one. */
export const PHONE_VERSION = '1.3.2';
/** The script's file, at the root of the site (scripts/build-phone.mjs). */
export const PHONE_SCRIPT = 'raynlens.user.js';
/** The address of the site as that file has it: the server writes its own in its place, each time it gives the script. */
export const SITE = 'https://raynlens.invalid/';

// The page and the script share the page's elements and its storage, not their variables.

/** On the page's root element: the version of the script at work there. */
export const SCRIPT_MARK = 'data-raynlens-phone';
/** An event of its document: the script is there, or has given back the team's code, which Safari erases from the storage of a site not
 *  opened for a week (../extension/remembered.ts COPY_KEY). */
export const SCRIPT_SAYS = 'raynlens-phone';
/** Another: the team's code was typed on the page, or its access closed there. */
export const PAGE_SAYS = 'raynlens-phone-page';
/** In that storage: the access was closed, and the script is not to give the code back. */
export const LEFT_KEY = 'raynlens.devLeft';
