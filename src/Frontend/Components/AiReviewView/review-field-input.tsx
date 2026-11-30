// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import MuiTextField from '@mui/material/TextField';

import type { AttributionFormBodyProps } from '../AttributionForm/attribution-form.types';
import { LicenseSubPanelAutocomplete } from '../AttributionForm/LicenseSubPanel/LicenseSubPanelAutocomplete';
import {
  isPackageFieldKey,
  PackageAutocomplete,
  type PackageFieldAttribute,
} from '../AttributionForm/PackageAutocomplete/PackageAutocomplete';
import { usePackageFieldDefaults } from '../AttributionForm/PackageSubPanel/PackageFields';

export type ReviewFieldAttribute =
  PackageFieldAttribute | 'copyright' | 'licenseName' | 'comment';

interface Props extends AttributionFormBodyProps {
  attribute: ReviewFieldAttribute;
  title: string;
  id: string;
  inputRef: (element: HTMLElement | null) => void;
}

export function ReviewFieldInput({ attribute, ...props }: Props) {
  const { id, inputRef, title, packageInfo, onEdit, onUpdate } = props;
  const focusProps = { id, inputRef, autoFocus: true };
  const updateLicense = (patch: Parameters<typeof onUpdate>[0]) => {
    if (onEdit) {
      void onEdit(() => onUpdate(patch));
    } else {
      onUpdate(patch);
    }
  };
  if (attribute === 'licenseName') {
    return (
      <LicenseSubPanelAutocomplete
        {...focusProps}
        licenseName={packageInfo.licenseName}
        licenseText={packageInfo.licenseText}
        onUpdate={updateLicense}
        hideTitle
        inlineSuggestions
        sx={{ flexBasis: 'auto' }}
      />
    );
  }
  if (isPackageFieldKey(attribute)) {
    return <PackageFieldInput {...props} attribute={attribute} />;
  }
  return (
    <MuiTextField
      {...focusProps}
      fullWidth
      multiline
      minRows={3}
      value={packageInfo[attribute] || ''}
      onChange={(event) => {
        const patch = { [attribute]: event.target.value };
        if (onEdit) {
          void onEdit(() => onUpdate(patch));
        } else {
          onUpdate(patch);
        }
      }}
      slotProps={{ htmlInput: { 'aria-label': title } }}
    />
  );
}

function PackageFieldInput({
  attribute,
  ...props
}: Omit<Props, 'attribute'> & { attribute: PackageFieldAttribute }) {
  const defaults = usePackageFieldDefaults(props.packageInfo, false);
  return (
    <PackageAutocomplete
      {...props}
      attribute={attribute}
      onEdit={props.onEdit}
      defaults={defaults[attribute]}
      showHighlight={false}
      autoFocus
      hideTitle
      inlineSuggestions
      sx={{ flexBasis: 'auto' }}
    />
  );
}
