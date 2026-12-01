export type InferOptions = {
  readonly prefixColumns?: string;
  readonly exclude?: string[];
  readonly include?: string[];
  readonly expandArrays?: boolean;
  readonly propertyDepth?: number;
  //readonly includeCaptures?: boolean; // TODO
};
