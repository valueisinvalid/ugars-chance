import { extract } from "./extract.js";
globalThis.readmarkCapture = () => extract(document, location.href);
