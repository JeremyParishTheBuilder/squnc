import type { InferOptions } from "../instruction/inferOptions.js";

export class PropertySelection {
  private readonly includePaths?: readonly (readonly string[])[];
  private readonly excludePaths: readonly (readonly string[])[];

  public constructor(private readonly options?: InferOptions) {
    this.includePaths = options?.include?.map(parsePropertyPath);

    this.excludePaths = options?.exclude?.map(parsePropertyPath) ?? [];
  }

  public isExcluded(path: readonly string[]): boolean {
    return this.excludePaths.some((excludedPath) =>
      isPathPrefix(excludedPath, path),
    );
  }

  public canTraverseObject(depth: number): boolean {
    const propertyDepth = this.options?.propertyDepth;

    return propertyDepth === undefined || depth < propertyDepth;
  }

  public canExpandArrays(): boolean {
    return this.options?.expandArrays !== false;
  }

  public shouldIncludeProperty(path: readonly string[]): boolean {
    if (this.isExcluded(path)) {
      return false;
    }

    if (this.includePaths === undefined) {
      return true;
    }

    return this.includePaths.some((includedPath) =>
      isPathPrefix(includedPath, path),
    );
  }

  public shouldVisit(path: readonly string[]): boolean {
    if (this.isExcluded(path)) {
      return false;
    }

    if (this.includePaths === undefined) {
      return true;
    }

    return this.includePaths.some(
      (includedPath) =>
        isPathPrefix(path, includedPath) || isPathPrefix(includedPath, path),
    );
  }

  public includesCaptures(): boolean {
    return this.options?.includeCaptures === true;
  }
}

function isPathPrefix(
  prefix: readonly string[],
  path: readonly string[],
): boolean {
  return (
    prefix.length <= path.length &&
    prefix.every((part, index) => part === path[index])
  );
}

function parsePropertyPath(path: string): readonly string[] {
  if (!path.trim()) {
    throw new Error("Property path cannot be empty.");
  }

  const parts = path.split(".");

  if (parts.some((part) => part.length === 0)) {
    throw new Error(`Invalid property path "${path}": empty property name.`);
  }

  return parts;
}
