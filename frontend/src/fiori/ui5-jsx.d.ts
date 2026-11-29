/* Created by Vioniqa */
import type { DetailedHTMLProps, HTMLAttributes } from "react";

type UI5Props<T = Record<string, unknown>> = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> &
  T & {
    slot?: string;
    [key: string]: unknown;
  };

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "ui5-avatar": UI5Props;
      "ui5-bar": UI5Props;
      "ui5-busy-indicator": UI5Props;
      "ui5-button": UI5Props;
      "ui5-card": UI5Props;
      "ui5-card-header": UI5Props;
      "ui5-checkbox": UI5Props;
      "ui5-dialog": UI5Props;
      "ui5-icon": UI5Props;
      "ui5-input": UI5Props;
      "ui5-label": UI5Props;
      "ui5-message-strip": UI5Props;
      "ui5-navigation-layout": UI5Props;
      "ui5-option": UI5Props;
      "ui5-segmented-button": UI5Props;
      "ui5-segmented-button-item": UI5Props;
      "ui5-select": UI5Props;
      "ui5-shellbar": UI5Props;
      "ui5-shellbar-item": UI5Props;
      "ui5-side-navigation": UI5Props;
      "ui5-side-navigation-group": UI5Props;
      "ui5-side-navigation-item": UI5Props;
      "ui5-side-navigation-sub-item": UI5Props;
      "ui5-tag": UI5Props;
      "ui5-title": UI5Props;
    }
  }
}
