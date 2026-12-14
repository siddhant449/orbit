/** Thrown when generated text is refused by the output gate; `message` is safe to show. Kept import-free so libraries can catch it. */
export class GeneratedTextRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeneratedTextRefused";
  }
}
