declare module "saxen" {
  type Attributes = () => Record<string, string> | false;
  export class Parser {
    on(what: "error", go: (error: Error) => void): this;
    on(what: "openTag", go: (name: string, attributes: Attributes, decode: (text: string) => string) => void): this;
    on(what: "closeTag", go: (name: string) => void): this;
    write(xml: string): this;
    end(): unknown;
  }
}
