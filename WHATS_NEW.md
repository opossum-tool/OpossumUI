<!--
SPDX-FileCopyrightText: Meta Platforms, Inc. and its affiliates
SPDX-FileCopyrightText: TNG Technology Consulting GmbH <https://www.tngtech.com>

SPDX-License-Identifier: CC0-1.0
-->

<!--
Users who have seen a lower revision are shown these notes on their next start.
When adding notes for the first new feature after a release, increment the revision
and delete the previous notes and screenshots.
-->
<!-- whats-new-revision: 3 -->

## AI Review

Open the new **AI Review** tab next to Audit and Report to work through
AI-generated attributions. Select an attribution on the left to inspect its
fields in the center, with linked resources on the right for checking the
underlying files.

Use **Needs human review** to focus on attributions with fields flagged by AI.
The other status filters help you find reviewed attributions, human-modified
values, and items needing follow-up. You can also search the attribution list.

Here, the unedited upstream address is flagged **Needs human review**.
Expanding the field reveals why AI flagged it and the supporting details.

![AI Review workspace with an expanded, unedited upstream address flagged Needs human review, its reason, and linked resources](docs/whats_new_screenshots/ai-review-overview.png 'See why a field needs human review before making changes.')

## Inspect and edit individual fields

Expand a field to see its full value and any explanation or supporting details
supplied with the AI data. Click a value to edit it. Human modifications remain
distinguishable from AI-generated values, and the **Original AI suggestion**
stays available for comparison. Choose **Restore AI value** to return to it.

In this example, the upstream address has been changed from a package registry
page to the project's documentation. The original suggestion and its explanation
are still visible below the edited value.

![Expanded upstream address field showing an edited value, the original AI suggestion, its explanation, and the review button](docs/whats_new_screenshots/ai-review-field.png 'Compare your changes with the original AI suggestion.')

## Record your review and track progress

Editing a value does not automatically mark it as reviewed. Once you have
checked a flagged field, choose **Mark as reviewed**, then save your changes.
The field shows **Reviewed** while retaining its original AI suggestion.
You can use **Undo review** if it needs another look.

Select **AI Review** in the progress-bar dropdown to track outstanding review
work across the project. As you save your reviews, the progress bar and status
counts update to reflect the remaining work.

![Reviewed upstream address with Undo review available, updated status counts, and the AI Review progress bar](docs/whats_new_screenshots/ai-review-reviewed.png 'Save your review and see what remains.')
