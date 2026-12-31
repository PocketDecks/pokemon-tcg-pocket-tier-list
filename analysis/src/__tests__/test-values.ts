import { expect } from "vitest";

import { isJsonObject, isJsonValue } from "../../../src/app/json";
import type { JsonObject } from "../../../src/app/json";
import { LimitlessError } from "../utils/limitless-client";

export const errorOf = (value: unknown): Error => {
  expect(value).toBeInstanceOf(Error);
  if (!(value instanceof Error)) throw new Error("expected an Error");
  return value;
};

export const aggregateErrorOf = (value: unknown): AggregateError => {
  expect(value).toBeInstanceOf(AggregateError);
  if (!(value instanceof AggregateError)) throw new Error("expected an AggregateError");
  return value;
};

export const limitlessErrorOf = (value: unknown): LimitlessError => {
  expect(value).toBeInstanceOf(LimitlessError);
  if (!(value instanceof LimitlessError)) throw new Error("expected a LimitlessError");
  return value;
};

export const jsonArrayOf = (text: string): unknown[] => {
  const value: unknown = JSON.parse(text);
  if (!isJsonValue(value) || !Array.isArray(value)) throw new Error("expected a JSON array");
  return value;
};

export const jsonObjectOf = (text: string): JsonObject => {
  const value: unknown = JSON.parse(text);
  if (!isJsonObject(value)) throw new Error("expected a JSON object");
  return value;
};
