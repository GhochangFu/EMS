import { z, addIssueToContext, INVALID, type ParseInput, type ParseReturnType, type ZodTypeAny } from "zod";

/**
 * An array whose length is checked **before** its elements are parsed (`F4.425`).
 *
 * `z.array(element).max(n)` parses every element and then reports the length,
 * so a request body that is one long array of wrong elements builds an error
 * object for each of them. For a payload format's `readings`, a union, a 512 kB
 * body of numbers took seconds and over a gigabyte. Here an array over its
 * maximum is one `too_big` issue and no element is read. Everything else, the
 * issue's text included, is Zod's own array.
 */
class BoundedArray<T extends ZodTypeAny> extends z.ZodArray<T> {
  override _parse(input: ParseInput): ParseReturnType<this["_output"]> {
    const max = this._def.maxLength;
    if (max !== null && Array.isArray(input.data) && input.data.length > max.value) {
      addIssueToContext(this._getOrReturnCtx(input), {
        code: z.ZodIssueCode.too_big,
        maximum: max.value,
        type: "array",
        inclusive: true,
        exact: false,
        ...(max.message === undefined ? {} : { message: max.message }),
      });
      return INVALID;
    }
    return super._parse(input);
  }
}

/** `z.array(element).min(min).max(max)`, refusing a longer array before it parses any element. */
export function boundedArray<T extends ZodTypeAny>(
  element: T,
  bounds: { readonly min: number; readonly max: number; readonly maxMessage?: string },
): z.ZodArray<T> {
  return new BoundedArray<T>(z.array(element).min(bounds.min).max(bounds.max, bounds.maxMessage)._def);
}
