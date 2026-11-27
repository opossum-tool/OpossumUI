// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import AddIcon from '@mui/icons-material/Add';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import {
  createFilterOptions,
  styled,
  type TextFieldProps,
} from '@mui/material';
import MuiBox from '@mui/material/Box';
import MuiIconButton from '@mui/material/IconButton';
import MuiTooltip from '@mui/material/Tooltip';
import type { SxProps } from '@mui/system';
import useEventCallback from '@mui/utils/useEventCallback';
import { compact, sortBy } from 'lodash-es';
import { memo, useEffect, useMemo, useRef } from 'react';

import { Criticality, type PackageInfo } from '../../../../shared/shared-types';
import { text } from '../../../../shared/text';
import { clickableIcon, OpossumColors } from '../../../shared-styles';
import { backend } from '../../../util/backendClient';
import { generatePurl } from '../../../util/handle-purl';
import {
  getPackageAttributeInvalidError,
  isPackageAttributeIncomplete,
} from '../../../util/input-validation';
import { openUrl } from '../../../util/open-url';
import { PackageSearchHooks } from '../../../util/package-search-hooks';
import { Autocomplete } from '../../Autocomplete/Autocomplete';
import { renderOccurrenceCount } from '../../Autocomplete/AutocompleteUtil';
import type { Confirm } from '../../ConfirmationDialog/ConfirmationDialog';
import { IconButton } from '../../IconButton/IconButton';
import { SourceIcon } from '../../Icons/Icons';
import { ValidationDisplay } from '../../ValidationDisplay/ValidationDisplay';
import type { PackagePatch } from '../attribution-form.types';

export type PackageAutocompleteAttribute = Extract<
  keyof PackageInfo,
  | 'packageType'
  | 'packageNamespace'
  | 'packageName'
  | 'packageVersion'
  | 'url'
  | 'licenseName'
>;

export const PACKAGE_FIELD_KEYS = [
  'packageName',
  'packageNamespace',
  'packageVersion',
  'packageType',
  'url',
] as const satisfies ReadonlyArray<PackageAutocompleteAttribute>;

export type PackageFieldAttribute = (typeof PACKAGE_FIELD_KEYS)[number];

export const PACKAGE_FIELD_METADATA: Record<
  PackageAutocompleteAttribute,
  { label: string }
> = {
  packageName: { label: text.attributionColumn.packageName },
  packageNamespace: { label: text.attributionColumn.packageNamespace },
  packageVersion: { label: text.attributionColumn.packageVersion },
  packageType: { label: text.attributionColumn.packageType },
  url: { label: text.attributionColumn.upstreamAddress },
  licenseName: { label: text.attributionColumn.licenseExpression },
};

export function isPackageFieldKey(key: string): key is PackageFieldAttribute {
  return PACKAGE_FIELD_KEYS.some((field) => field === key);
}

interface Props {
  id?: string;
  title: string;
  attribute: PackageAutocompleteAttribute;
  packageInfo: PackageInfo;
  endAdornment?: React.ReactNode | Array<React.ReactNode>;
  defaults?: Array<PackageInfo>;
  readOnly?: boolean;
  disabled?: boolean;
  showHighlight: boolean | undefined;
  onUpdate: (patch: PackagePatch) => void;
  onEdit?: Confirm;
  color?: TextFieldProps['color'];
  focused?: boolean;
  openOnFocus?: boolean;
  onCommit?: (patch: PackagePatch) => void;
  inputRef?: React.Ref<HTMLInputElement>;
  autoFocus?: boolean;
  hideTitle?: boolean;
  inlineSuggestions?: boolean;
  disableCloseOnSelect?: boolean;
  inputDataTestId?: string;
  sx?: SxProps;
}

const EMPTY_SUGGESTIONS: Array<PackageInfo> = [];

const AddIconButton = styled(MuiIconButton)({
  backgroundColor: OpossumColors.lightestGrey,
  '&:hover': { backgroundColor: OpossumColors.lightGrey },
});

export function PackageAutocomplete({
  id,
  attribute,
  title,
  packageInfo,
  endAdornment,
  defaults = EMPTY_SUGGESTIONS,
  readOnly,
  disabled,
  showHighlight,
  onUpdate,
  onEdit,
  color,
  focused,
  openOnFocus,
  onCommit,
  inputRef,
  autoFocus,
  hideTitle = false,
  inlineSuggestions = false,
  disableCloseOnSelect,
  inputDataTestId,
  sx,
}: Props) {
  const attributeValue = packageInfo[attribute] || '';
  const { enrichPackageInfo } = PackageSearchHooks.useEnrichPackageInfo();

  const autoCompleteResult = backend.autoCompleteOptions.useQuery({
    attributeName: attribute,
  });

  const options = useMemo(() => {
    const manual = autoCompleteResult.data
      ? toPackageInfoOptions(
          attribute,
          autoCompleteResult.data.manual,
          text.attributionColumn.fromAttributions,
        )
      : [];
    const external = autoCompleteResult.data
      ? toPackageInfoOptions(
          attribute,
          autoCompleteResult.data.external,
          text.attributionColumn.fromSignals,
        )
      : [];

    return [...defaults, ...manual, ...external];
  }, [attribute, autoCompleteResult.data, defaults]);

  const highlighting = useMemo(() => {
    if (!showHighlight) {
      return undefined;
    }
    if (isPackageAttributeIncomplete(attribute, packageInfo)) {
      return 'warning';
    }
    return undefined;
  }, [attribute, packageInfo, showHighlight]);

  const errorMessage = getPackageAttributeInvalidError(attribute, packageInfo);
  const inputProps = useMemo(() => ({ color, focused }), [color, focused]);
  const packageInfoRef = useRef(packageInfo);
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    packageInfoRef.current = packageInfo;
  });

  const onSelection = useEventCallback(async (value: PackageInfo | string) => {
    if (
      readOnly ||
      disabled ||
      typeof value === 'string' ||
      (value[attribute] === packageInfo[attribute] && !onCommit)
    ) {
      return;
    }
    const update = () => {
      const patch = {
        [attribute]: value[attribute],
        ...(attribute === 'licenseName' ? { licenseText: '' } : null),
      };
      onUpdate(patch);
      onCommit?.(patch);
    };
    if (onEdit) {
      await onEdit(update);
    } else {
      update();
    }
  });
  const onInput = useEventCallback(async (value: string) => {
    if (readOnly || disabled || packageInfo[attribute] === value) {
      return;
    }
    const update = () => onUpdate({ [attribute]: value });
    if (onEdit) {
      await onEdit(update);
    } else {
      update();
    }
  });
  const onSuggestionEnrich = useEventCallback(
    async (option: Omit<PackageInfo, 'id'>, closePopper: () => void) => {
      const originId = packageInfo.id;
      const merged: PackageInfo = { ...packageInfo, ...option };
      const enrich = async () => {
        const enriched = (await enrichPackageInfo(merged)) || merged;
        if (isMountedRef.current && packageInfoRef.current.id === originId) {
          const patch = toPackagePatch(enriched);
          onUpdate(patch);
          onCommit?.(patch);
        }
        closePopper();
      };
      if (onEdit) {
        await onEdit(enrich);
      } else {
        await enrich();
      }
    },
  );

  return (
    <MuiBox
      data-testid={`autocomplete-${attribute}`}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        flexBasis: 0,
        ...sx,
      }}
    >
      <PackageAutocompleteInput
        id={id}
        title={title}
        disabled={disabled}
        readOnly={readOnly}
        inputProps={inputProps}
        inputRef={inputRef}
        autoFocus={autoFocus}
        hideTitle={hideTitle}
        inlineSuggestions={inlineSuggestions}
        inputDataTestId={inputDataTestId}
        highlighting={highlighting}
        options={options}
        forceTop={!!errorMessage}
        value={attributeValue}
        attribute={attribute}
        onSelection={onSelection}
        onInput={onInput}
        onSuggestionEnrich={onSuggestionEnrich}
        openOnFocus={openOnFocus}
        endAdornment={endAdornment}
        disableCloseOnSelect={disableCloseOnSelect}
      />
      <ValidationDisplay
        messages={errorMessage ? [errorMessage] : []}
        severity="error"
      />
    </MuiBox>
  );
}

const PackageAutocompleteInput = memo(
  ({
    id,
    attribute,
    title,
    disabled,
    readOnly,
    highlighting,
    options,
    forceTop,
    value,
    inputProps,
    inputRef,
    autoFocus,
    hideTitle,
    inlineSuggestions,
    inputDataTestId,
    endAdornment,
    disableCloseOnSelect,
    onSelection,
    onInput,
    onSuggestionEnrich,
    openOnFocus,
  }: Omit<
    Props,
    | 'packageInfo'
    | 'defaults'
    | 'showHighlight'
    | 'onUpdate'
    | 'onCommit'
    | 'onEdit'
    | 'color'
    | 'focused'
    | 'sx'
  > & {
    highlighting: 'warning' | undefined;
    options: Array<PackageInfo>;
    forceTop: boolean;
    value: string;
    inputProps: {
      color: TextFieldProps['color'];
      focused: boolean | undefined;
    };
    onSelection: (value: PackageInfo | string) => Promise<void>;
    onInput: (value: string) => Promise<void>;
    onSuggestionEnrich: (
      option: Omit<PackageInfo, 'id'>,
      closePopper: () => void,
    ) => Promise<void>;
  }) => {
    return (
      <Autocomplete<PackageInfo, false, true, true>
        id={id}
        title={hideTitle ? undefined : title}
        aria-label={hideTitle ? title : undefined}
        inlineSuggestions={inlineSuggestions}
        inputRef={inputRef}
        autoFocus={autoFocus}
        disabled={disabled}
        readOnly={readOnly}
        autoHighlight
        openOnFocus={openOnFocus}
        disableClearable
        freeSolo
        inputValue={value}
        inputProps={inputProps}
        inputDataTestId={inputDataTestId}
        highlighting={highlighting}
        options={options}
        forceTop={forceTop}
        value={value}
        getOptionLabel={(option) =>
          typeof option === 'string' ? option : option[attribute] || ''
        }
        getOptionKey={(option) =>
          typeof option === 'string'
            ? option
            : compact([
                option.copyright,
                option.licenseName,
                option[attribute],
                generatePurl(option),
              ]).join()
        }
        renderOptionStartIcon={(option) => renderOccurrenceCount(option.count)}
        renderOptionEndIcon={({ id: _id, ...option }, { closePopper }) =>
          option.synthetic && !readOnly && !disabled ? (
            <MuiTooltip
              title={text.attributionColumn.useAutocompleteSuggestion}
              enterDelay={1000}
              disableInteractive
            >
              <AddIconButton
                onClick={(event) => {
                  event.stopPropagation();
                  void onSuggestionEnrich(option, closePopper);
                }}
                size={'small'}
              >
                <AddIcon fontSize={'inherit'} color={'primary'} />
              </AddIconButton>
            </MuiTooltip>
          ) : null
        }
        filterOptions={createFilterOptions({
          stringify: (option) =>
            attribute === 'packageName'
              ? `${option.packageName || ''}${option.packageNamespace || ''}`
              : `${option[attribute] || ''} ${option.suffix || ''}`.trim(),
        })}
        isOptionEqualToValue={(option, selectedValue) =>
          option[attribute] === selectedValue
        }
        groupBy={(option) => option.source?.name || text.generic.unknown}
        groupProps={{
          icon: () => <SourceIcon noTooltip />,
          action: ({ name }) => (
            <IconButton
              hidden={name !== text.attributionColumn.openSourceInsights}
              onClick={() => openUrl('https://www.deps.dev')}
              icon={<OpenInNewIcon sx={clickableIcon} />}
            />
          ),
        }}
        optionText={{
          primary: (option) =>
            typeof option === 'string'
              ? option
              : `${option[attribute] || ''} ${option.suffix || ''}`.trim(),
          secondary: (option) =>
            typeof option === 'string' ? option : generatePurl(option),
        }}
        onChange={(_, selectedValue) => void onSelection(selectedValue)}
        onInputChange={(event, inputValue) => {
          if (event) {
            void onInput(inputValue);
          }
        }}
        endAdornment={endAdornment}
        disableCloseOnSelect={disableCloseOnSelect}
      />
    );
  },
);

export function toPackagePatch(packageInfo: PackageInfo): PackagePatch {
  return {
    packageName: packageInfo.packageName,
    packageNamespace: packageInfo.packageNamespace,
    packageVersion: packageInfo.packageVersion,
    packageType: packageInfo.packageType,
    url: packageInfo.url,
    copyright: packageInfo.copyright,
    licenseName: packageInfo.licenseName,
    licenseText: packageInfo.licenseText,
    comment: packageInfo.comment,
  };
}

function toPackageInfoOptions<A extends string>(
  attributeName: A,
  items: Array<{
    contained_uuid: string;
    value: string;
    count: number;
  }>,
  sourceName: string,
): Array<PackageInfo> {
  return sortBy(
    items.map<PackageInfo>((item) => ({
      [attributeName]: item.value,
      count: item.count,
      source: { name: sourceName },
      criticality: Criticality.None,
      id: item.contained_uuid,
    })),
    ({ count }) => -(count ?? 0),
  );
}
