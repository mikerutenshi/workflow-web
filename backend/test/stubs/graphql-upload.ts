import { GraphQLScalarType } from 'graphql';

// graphql-upload is ESM-only (.mjs), which Jest's CommonJS runtime can't load.
// The e2e suite doesn't upload files, so a same-named scalar keeps the schema
// building. Mapped in jest-e2e.json.
const GraphQLUpload = new GraphQLScalarType({
  name: 'Upload',
  description: 'The `Upload` scalar type represents a file upload.',
});

export default GraphQLUpload;
