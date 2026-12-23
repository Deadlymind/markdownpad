import DOMPurify from "dompurify";

/**
 * Markdown may contain raw HTML, and Markdown pasted from elsewhere cannot be trusted. Every
 * rendered document goes through DOMPurify before it is shown, exported or copied.
 *
 * On top of DOMPurify's defaults (no scripts, no event handlers, no `javascript:` links):
 *  - no SVG or MathML from the source (KaTeX and Mermaid output is added afterwards by the app)
 *  - no `<style>`, forms or form controls, apart from the task-list checkboxes
 *  - no inline `style`, except the text alignment that Markdown tables produce
 *  - only the class names the renderer itself emits, so pasted HTML cannot borrow the app's
 *    utility classes to cover the page
 */

const CLASS_ALLOWED = /^(?:hljs(?:-[\w-]+)?|language-[\w+#.-]+|md-[\w-]+|footnote[\w-]*|footnotes[\w-]*|task-list-item(?:-checkbox)?|contains-task-list)$/;
const ALIGN_STYLE = /^text-align:\s*(?:left|right|center)\s*;?$/i;
const URI_ALLOWED = /^(?:(?:https?|mailto|tel|attachment|blob):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i;

let configured = false;

function configure() {
  if (configured) return;
  configured = true;

  DOMPurify.addHook("uponSanitizeAttribute", (node, data) => {
    if (data.attrName === "style") {
      const cell = node.nodeName === "TD" || node.nodeName === "TH";
      if (!cell || !ALIGN_STYLE.test(data.attrValue.trim())) data.keepAttr = false;
    } else if (data.attrName === "class") {
      const kept = data.attrValue.split(/\s+/).filter((name) => CLASS_ALLOWED.test(name));
      if (kept.length > 0) data.attrValue = kept.join(" ");
      else data.keepAttr = false;
    } else if (data.attrName === "id" && /^H[1-6]$/.test(node.nodeName)) {
      // The sanitiser drops an id that is also the name of a document property (title, links, images,
      // forms, location...), which left the contents list and the outline with dead links for such headings.
      data.forceKeepAttr = true;
    }
  });

  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.nodeName === "A" || node.nodeName === "AREA") {
      const href = node.getAttribute("href");
      if (href && !href.startsWith("#")) {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer nofollow");
      }
    } else if (node.nodeName === "INPUT") {
      // The only input a document may contain is a checkbox.
      for (const attr of [...node.attributes]) {
        if (!["checked", "class", "disabled", "aria-label"].includes(attr.name)) node.removeAttribute(attr.name);
      }
      node.setAttribute("type", "checkbox");
    }
  });
}

export function sanitizeHtml(html: string): string {
  configure();
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "button", "select", "option", "optgroup", "textarea", "fieldset", "dialog", "datalist", "output", "meter", "progress"],
    FORBID_ATTR: ["name", "action", "formaction", "contenteditable", "autofocus", "tabindex", "draggable", "slot", "part", "is", "srcset", "ping", "background", "poster"],
    ALLOWED_URI_REGEXP: URI_ALLOWED,
    ALLOW_UNKNOWN_PROTOCOLS: false,
  });
}
