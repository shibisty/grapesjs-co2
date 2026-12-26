/** The part of CO2.js (@tgwf/co2, Apache-2.0) this plugin uses. */
declare module '@tgwf/co2' {
  export interface Co2Options {
    model?: 'swd' | '1byte';
    version?: 3 | 4;
    rating?: boolean;
    results?: 'segment';
  }
  export type Co2Result = number | { total: number; rating?: string | null };
  export class co2 {
    constructor(options?: Co2Options);
    perByte(bytes: number, green?: boolean): Co2Result;
    perVisit(bytes: number, green?: boolean): Co2Result;
  }
  type GreenCheck = (domain: string, optionsOrAgentId?: string | { userAgentIdentifier?: string; verbose?: boolean }) => Promise<boolean>;
  /** The browser (ESM) build exports the check function itself, the Node build an object with `check`. */
  export const hosting: GreenCheck | { check: GreenCheck };
}
