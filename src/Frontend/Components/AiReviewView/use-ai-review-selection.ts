// SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
// SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>
//
// SPDX-License-Identifier: Apache-2.0
import { useEffect } from 'react';

import { changeSelectedAttributionOrOpenUnsavedPopup } from '../../state/actions/popup-actions/popup-actions';
import { useAppDispatch } from '../../state/hooks';
import type { useAttributionPages } from '../../util/use-attribution-pages';

export function useAiReviewSelection({
  attributionPages,
  selectedAttributionId,
  isPackageInfoDirty,
}: {
  attributionPages: ReturnType<typeof useAttributionPages>;
  selectedAttributionId: string;
  isPackageInfoDirty: boolean;
}) {
  const dispatch = useAppDispatch();
  const firstAttribution = Object.values(
    attributionPages.attributions ?? {},
  )[0];
  const selectedAttributionIsLoaded =
    selectedAttributionId !== '' &&
    Object.hasOwn(attributionPages.attributions ?? {}, selectedAttributionId);
  const selectedAttributionMatchesCriteria =
    selectedAttributionIsLoaded ||
    (attributionPages.navigationIsSuccess &&
      !attributionPages.navigationFetching &&
      !attributionPages.navigationIsError &&
      attributionPages.navigationResult?.found === true);

  useEffect(() => {
    if (
      !attributionPages.isSuccess ||
      attributionPages.isError ||
      attributionPages.isFetching ||
      isPackageInfoDirty
    ) {
      return;
    }

    if (selectedAttributionId) {
      // A selected attribution missing from loaded pages may still match; wait for the locate query before replacing it.
      if (selectedAttributionMatchesCriteria) {
        return;
      }
      if (
        attributionPages.navigationFetching ||
        attributionPages.navigationIsError ||
        !attributionPages.navigationIsSuccess ||
        !attributionPages.navigationResult
      ) {
        return;
      }
    }

    if (!firstAttribution && !selectedAttributionId) {
      return;
    }
    dispatch(
      changeSelectedAttributionOrOpenUnsavedPopup(firstAttribution ?? null),
    );
  }, [
    attributionPages.attributions,
    attributionPages.isError,
    attributionPages.isFetching,
    attributionPages.isSuccess,
    attributionPages.navigationFetching,
    attributionPages.navigationIsError,
    attributionPages.navigationIsSuccess,
    attributionPages.navigationResult,
    dispatch,
    firstAttribution,
    isPackageInfoDirty,
    selectedAttributionId,
    selectedAttributionMatchesCriteria,
  ]);
}
