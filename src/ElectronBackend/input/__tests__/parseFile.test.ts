// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import AdmZip from 'adm-zip';

import { writeOpossumFile } from '../../../shared/write-file';
import { SPLIT_INFO_FILE_NAME } from '../../../shared/write-file-utils';
import { faker } from '../../../testing/Faker';
import type {
  OpossumOutputFile,
  ParsedOpossumInputAndOutput,
  ParsedOpossumInputFile,
  ParsedOpossumOutputFile,
} from '../../types/types';
import { parseOpossumFile } from '../parseFile';

const testUuid: string = faker.string.uuid();
const correctInput: ParsedOpossumInputFile = {
  metadata: {
    projectId: '2a58a469-738e-4508-98d3-a27bce6e71f7',
    fileCreationDate: '2020-07-23 11:47:13.764544',
  },
  config: {
    classifications: {
      0: 'GOOD',
      1: 'BAD',
    },
  },
  externalAttributions: {
    [testUuid]: {
      source: {
        name: 'Clearlydefined',
        documentConfidence: 90.5,
      },
      attributionConfidence: 0,
      comment: 'https://www.npmjs.com/package/sample',
      packageName: 'Sample package',
      packageVersion: '16.13.1',
      preSelected: true,
      copyright:
        '(c) Jane Doe\nCopyright (c) 2013-present, Doe, Inc.\nCopyright (c) Doe, Inc. and its affiliates.',
      licenseText:
        'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated' +
        ' documentation files (the "Software"), to deal in the Software without restriction, including without ' +
        'limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies ' +
        'of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following ' +
        'conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or ' +
        'substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, ' +
        'EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR ' +
        'PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, ' +
        'DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR ' +
        'IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
      originIds: ['1b937bb4-7176-40a1-bdc1-c3175ad376b9'],
    },
  },
  resources: {
    folder: {
      Types: {
        'types.ts': 1,
      },
    },
  },
  resourcesToAttributions: {
    '/folder/Types/types.ts': [testUuid],
  },
  attributionBreakpoints: ['/deep/path/please_no_attribution/'],
};

const corruptInput = {
  metadata: {
    projectId: '2a58a469-738e-4508-98d3-a27bce6e71f7',
    fileCreationDate: '2020-07-23 11:47:13.764544',
  },
  attributionsFromDb: {
    '/ElectronBackend/main.ts': [
      {
        source: {
          name: 'Clearlydefined',
          documentConfidence: 90.5,
        },
        attributionConfidence: 1,
        comment: '',
        packageName: 'Some package',
        packageVersion: '16.13.1',
        url: 'https://www.npmjs.com/package/sample',
        copyright:
          '(c) Jane Doe\nCopyright (c) 2013-present, Doe, Inc.\nCopyright (c) Doe, Inc. and its affiliates.',
        licenseText:
          'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated' +
          ' documentation files (the "Software"), to deal in the Software without restriction, including without' +
          ' limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies' +
          ' of the Software, and to permit persons to whom the Software is furnished to do so, subject to the' +
          ' following conditions:\n\nThe above copyright notice and this permission notice shall be included in' +
          ' all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT ' +
          'WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,' +
          ' FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS' +
          ' BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,' +
          ' ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
      },
    ],
  },
  resources: {
    folder: 'A string here is incorrect',
  },
};

const correctOutput: OpossumOutputFile = {
  metadata: {
    projectId: '2a58a469-738e-4508-98d3-a27bce6e71f7',
    fileCreationDate: 'Attributions',
  },
  manualAttributions: {
    [testUuid]: {
      packageName: 'Some package',
      packageVersion: '16.0.1',
      licenseText: '',
      needsReview: true,
      preferred: true,
      preferredOverOriginIds: ['test-id'],
      ...{ aiAttributes: { arbitrary: [1, { nested: true }] } },
    },
  },
  resourcesToAttributions: {
    '/folder/Types/types.ts': [testUuid],
  },
  resolvedExternalAttributions: [],
};

const correctParsedOutput: ParsedOpossumOutputFile = {
  ...correctOutput,
  resolvedExternalAttributions: [],
};

describe('parseOpossumFile', () => {
  it('reads a .opossum file with only input correctly', async () => {
    const opossumFilePath = await writeOpossumFile({
      input: correctInput,
      path: faker.outputPath(`${faker.string.uuid()}.opossum`),
    });

    const parsingResult = (await parseOpossumFile(
      opossumFilePath,
    )) as ParsedOpossumInputAndOutput;
    expect(parsingResult.input).toStrictEqual(correctInput);
    expect(parsingResult.output).toBeNull();
  });

  it('reads a .opossum file with input and output correctly', async () => {
    const opossumFilePath = await writeOpossumFile({
      input: correctInput,
      output: correctOutput,
      path: faker.outputPath(`${faker.string.uuid()}.opossum`),
    });

    const parsingResult = (await parseOpossumFile(
      opossumFilePath,
    )) as ParsedOpossumInputAndOutput;
    expect(parsingResult.input).toStrictEqual(correctInput);
    expect(parsingResult.output).toStrictEqual(correctParsedOutput);
  });

  it.each([true, false, undefined])(
    'parses humanModified=%s AI metadata',
    async (humanModified) => {
      const output = structuredClone(correctOutput);
      output.manualAttributions[testUuid] = {
        ...output.manualAttributions[testUuid],
        ...{
          aiAttributes:
            humanModified === undefined
              ? { model: 'kept' }
              : { model: 'kept', humanModified },
        },
      };
      const path = await writeOpossumFile({
        input: correctInput,
        output,
        path: faker.outputPath(`${faker.string.uuid()}.opossum`),
      });
      const result = await parseOpossumFile(path);
      const parsed = result as ParsedOpossumInputAndOutput;
      const manualAttribution = parsed.output?.manualAttributions[testUuid] as
        { aiAttributes?: unknown } | undefined;
      expect(manualAttribution?.aiAttributes).toStrictEqual(
        humanModified === undefined
          ? { model: 'kept' }
          : { model: 'kept', humanModified },
      );
    },
  );

  it.each([
    undefined,
    {},
    { license: 'Needs review' },
    { future: { nested: [1, true] } },
  ])('preserves opaque deferredFields metadata: %j', async (deferredFields) => {
    const output = structuredClone(correctOutput);
    output.manualAttributions[testUuid].aiAttributes = { deferredFields };
    const path = faker.outputPath(`${faker.string.uuid()}.opossum`);
    await writeOpossumFile({ input: correctInput, output, path });

    const parsed = (await parseOpossumFile(
      path,
    )) as ParsedOpossumInputAndOutput;
    expect(parsed.output?.manualAttributions[testUuid].aiAttributes).toEqual(
      deferredFields === undefined ? {} : { deferredFields },
    );
  });

  it('accepts and preserves unknown AI field names', async () => {
    const aiAttributes = {
      fields: {
        licenseName: { value: 'MIT' },
        futureField: { value: false, nested: ['kept'] },
        futureScalar: 'also kept',
      },
    };
    const output = structuredClone(correctOutput);
    output.manualAttributions[testUuid].aiAttributes = aiAttributes;
    const path = faker.outputPath(`${faker.string.uuid()}.opossum`);
    await writeOpossumFile({ input: correctInput, output, path });
    const parsed = (await parseOpossumFile(
      path,
    )) as ParsedOpossumInputAndOutput;
    expect(parsed.output?.manualAttributions[testUuid].aiAttributes).toEqual(
      aiAttributes,
    );
  });

  it.each([true, false, undefined])(
    'preserves original firstParty=%s AI metadata as a boolean',
    async (value) => {
      const output = structuredClone(correctOutput);
      const aiAttributes = {
        fields: {
          firstParty: {
            value,
            reason: 'Ownership evidence',
            deferred: true,
            reviewed: true,
          },
        },
      };
      output.manualAttributions[testUuid].aiAttributes = aiAttributes;
      const path = faker.outputPath(`${faker.string.uuid()}.opossum`);
      await writeOpossumFile({ input: correctInput, output, path });
      const parsed = (await parseOpossumFile(
        path,
      )) as ParsedOpossumInputAndOutput;
      expect(parsed.output?.manualAttributions[testUuid].aiAttributes).toEqual(
        aiAttributes,
      );
    },
  );

  it.each([
    { deferred: true, reviewed: true },
    { deferred: true, reviewed: false },
    { deferred: false, reviewed: false },
    { reviewed: false },
    { deferred: false },
    {},
  ])('preserves valid deferral and review flags: %j', async (flags) => {
    const output = structuredClone(correctOutput);
    const aiAttributes = {
      fields: { packageName: { value: 'package', ...flags } },
    };
    output.manualAttributions[testUuid].aiAttributes = aiAttributes;
    const path = faker.outputPath(`${faker.string.uuid()}.opossum`);
    await writeOpossumFile({ input: correctInput, output, path });
    const parsed = (await parseOpossumFile(
      path,
    )) as ParsedOpossumInputAndOutput;
    expect(parsed.output?.manualAttributions[testUuid].aiAttributes).toEqual(
      aiAttributes,
    );
  });

  it.each([
    { fields: null },
    { fields: [] },
    { fields: { licenseName: 'MIT' } },
    { fields: { licenseName: { value: false } } },
    { fields: { copyright: { deferred: 'yes' } } },
    { fields: { copyright: { reviewed: 'yes' } } },
    { fields: { copyright: { reviewed: null } } },
    { fields: { copyright: { reviewed: true } } },
    { fields: { copyright: { deferred: false, reviewed: true } } },
    { fields: { firstParty: { reviewed: true } } },
    { fields: { firstParty: { deferred: false, reviewed: true } } },
    { fields: { url: { reason: null } } },
    { fields: { packageName: { details: [] } } },
    { fields: { firstParty: { value: 'true' } } },
    { fields: { firstParty: { value: 0 } } },
    { fields: { firstParty: { value: null } } },
  ])('rejects invalid AI fields: %j', async (aiAttributes) => {
    const output = {
      ...structuredClone(correctOutput),
      manualAttributions: { [testUuid]: { aiAttributes } },
    };
    const path = faker.outputPath(`${faker.string.uuid()}.opossum`);
    await writeOpossumFile({ input: correctInput, output, path });
    expect(await parseOpossumFile(path)).toMatchObject({
      type: 'jsonParsingError',
    });
  });

  it.each([null, [], 'reason', false, 1])(
    'rejects non-object deferredFields metadata: %j',
    async (deferredFields) => {
      const output = {
        ...structuredClone(correctOutput),
        manualAttributions: {
          [testUuid]: { aiAttributes: { deferredFields } },
        },
      };
      const path = faker.outputPath(`${faker.string.uuid()}.opossum`);
      await writeOpossumFile({ input: correctInput, output, path });

      expect(await parseOpossumFile(path)).toMatchObject({
        type: 'jsonParsingError',
      });
    },
  );

  it('returns JSONParsingError on an incorrect .opossum file', async () => {
    const opossumFilePath = await writeOpossumFile({
      input: corruptInput,
      output: correctOutput,
      path: faker.outputPath(`${faker.string.uuid()}.opossum`),
    });

    const result = await parseOpossumFile(opossumFilePath);
    expect(result).toEqual({
      message: expect.any(String),
      type: 'jsonParsingError',
    });
  });

  it.each([null, []])(
    'rejects non-object AI attribution metadata: %j',
    async (value) => {
      const invalidOutput = {
        ...structuredClone(correctOutput),
        manualAttributions: {
          ...structuredClone(correctOutput.manualAttributions),
          [testUuid]: {
            ...structuredClone(correctOutput.manualAttributions[testUuid]),
            aiAttributes: value,
          },
        },
      };
      const opossumFilePath = await writeOpossumFile({
        input: correctInput,
        output: invalidOutput,
        path: faker.outputPath(`${faker.string.uuid()}.opossum`),
      });

      expect(await parseOpossumFile(opossumFilePath)).toMatchObject({
        type: 'jsonParsingError',
      });
    },
  );

  it.each(['yes', 0, null])(
    'rejects non-boolean humanModified AI metadata: %j',
    async (humanModified) => {
      const invalidOutput = {
        ...structuredClone(correctOutput),
        manualAttributions: {
          ...structuredClone(correctOutput.manualAttributions),
          [testUuid]: {
            ...structuredClone(correctOutput.manualAttributions[testUuid]),
            aiAttributes: { humanModified },
          },
        },
      };
      const opossumFilePath = await writeOpossumFile({
        input: correctInput,
        output: invalidOutput,
        path: faker.outputPath(`${faker.string.uuid()}.opossum`),
      });

      expect(await parseOpossumFile(opossumFilePath)).toMatchObject({
        type: 'jsonParsingError',
      });
    },
  );

  it('rejects split metadata without readonly rules', async () => {
    const opossumFilePath = await writeOpossumFile({
      input: correctInput,
      path: faker.outputPath(`${faker.string.uuid()}.opossum`),
    });
    const zip = new AdmZip(opossumFilePath);
    zip.addFile(
      SPLIT_INFO_FILE_NAME,
      Buffer.from(JSON.stringify({ readonlyRules: [] })),
    );
    await zip.writeZipPromise(opossumFilePath);

    const result = await parseOpossumFile(opossumFilePath);

    expect(result).toEqual({
      message: expect.any(String),
      type: 'jsonParsingError',
    });
  });
});
