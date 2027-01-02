import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  ButtonHTMLAttributes,
  DialogHTMLAttributes,
  DOMAttributes,
  InputHTMLAttributes,
} from "react";
import { describe, expect, expectTypeOf, it } from "vitest";
import type * as UI from "../index.js";

/**
 * Guards conventions 10.1 "Action naming" (#96, resolved question 39): across every public
 * `*Props` type, a key named `action` or `…Action` is a transition action (every function member
 * of its type returns `unknown`, as `Action` / `ChangeAction` do; `UrgentChangeHandler` returns
 * `void` and fails), and the library's own `on*` keys are exactly the handlers of conventions 2.1
 * (#148): `Combobox.Root`'s `onInputValueChange`, `Calendar.Root`'s `onMonthChange` (#356) and
 * `OTPField.Root`'s `onValueChange` (#171), each typed `UrgentChangeHandler`, `EventLogProvider`'s `onEvent` (#288, conventions 16.1) and
 * `ActionErrorProvider`'s `onError`. An overlay's `open` has no handler (conventions 2.1). DOM pass-through props (`onClick`, `onClose`, `formAction`, …) are
 * excluded when their type is React's. `Form.Root`'s `action` is React's form channel (a URL
 * string or `(formData) => unknown`): its function part returns `unknown` and passes, as it
 * should.
 *
 * Scope: `*Props` types only (conventions 10.1). Exported option objects with callbacks
 * (`ToastActionOptions.action`) are not checked here; `ToastOptions.onClose` has its own row. The check is by
 * return type, not behaviour: whether a component really runs an action in a transition is
 * covered by each component's pending / transition tests.
 *
 * The type-level assertions are enforced by `pnpm typecheck` (`tsc` over the test files); at
 * vitest runtime `expectTypeOf` is a no-op. A newly exported Props type fails the runtime
 * completeness check below until it is added to `PublicProps` and `listedKeys`.
 */

/**
 * React's types for the keys a part may pass through from `ComponentPropsWithRef<...>` to its DOM
 * element: the event handlers (`DOMAttributes`), `<dialog>`'s `onCancel` / `onClose` (Dialog.Popup,
 * Popover.Popup) and `<button>` / `<input>`'s `formAction`. `any` as the element type, so a
 * handler typed for any element matches.
 */
type DomProps = DOMAttributes<any> &
  DialogHTMLAttributes<any> &
  ButtonHTMLAttributes<any> &
  InputHTMLAttributes<any>;

/**
 * Keys of `P` that are DOM pass-throughs: named like a React DOM prop **and** typed like it (both
 * ways assignable), so a library prop that reuses a DOM name with its own type is still checked.
 */
type DomPassThroughKeys<P> = {
  [K in Extract<keyof P, keyof DomProps>]-?: [NonNullable<P[K]>] extends [NonNullable<DomProps[K]>]
    ? [NonNullable<DomProps[K]>] extends [NonNullable<P[K]>]
      ? K
      : never
    : never;
}[Extract<keyof P, keyof DomProps>];

/** The function members of a prop's type (`Form.Root`'s `action` also accepts a URL string). */
type FunctionPart<T> = Extract<NonNullable<T>, (...args: never[]) => unknown>;

/**
 * `true` for each function member returning `unknown` (a transition action), `false` for each
 * other one: distributive, so `ChangeAction<T> | ((next: T) => void)` yields `boolean`.
 */
type ReturnsUnknown<F> = F extends (...args: never[]) => infer R
  ? unknown extends R
    ? true
    : false
  : false;

type ActionKeys<P> = Exclude<Extract<keyof P, "action" | `${string}Action`>, DomPassThroughKeys<P>>;

/**
 * Keys named `action` or `…Action` whose value is not a transition action: it has no function
 * member, or one of its function members does not return `unknown`. A key typed `never` is a
 * prop a variant rules out (`Tree.Root`'s `valueChangeAction` without selection), not a prop.
 */
type NonTransitionActionKeys<P> = {
  [K in ActionKeys<P>]-?: [NonNullable<P[K]>] extends [never]
    ? never
    : [FunctionPart<P[K]>] extends [never]
      ? K
      : false extends ReturnsUnknown<FunctionPart<P[K]>>
        ? K
        : never;
}[ActionKeys<P>];

/** `on*` keys that are not DOM pass-throughs, i.e. the library's own. */
type OwnHandlerKeys<P> = Exclude<Extract<keyof P, `on${string}`>, DomPassThroughKeys<P>>;

type PublicProps = {
  ActionErrorProviderProps: UI.ActionErrorProviderProps;
  ExclusiveActionsProps: UI.ExclusiveActionsProps;
  AccordionItemProps: UI.AccordionItemProps;
  AccordionPanelProps: UI.AccordionPanelProps;
  AccordionRootBaseProps: UI.AccordionRootBaseProps;
  AccordionRootExclusiveProps: UI.AccordionRootExclusiveProps;
  AccordionRootMultipleProps: UI.AccordionRootMultipleProps;
  AccordionRootProps: UI.AccordionRootProps;
  AccordionTriggerProps: UI.AccordionTriggerProps;
  AlertDialogActionProps: UI.AlertDialogActionProps;
  AlertDialogCancelProps: UI.AlertDialogCancelProps;
  AlertDialogDescriptionProps: UI.AlertDialogDescriptionProps;
  AlertDialogFormProps: UI.AlertDialogFormProps;
  AlertDialogPopupProps: UI.AlertDialogPopupProps;
  AlertDialogRootProps: UI.AlertDialogRootProps;
  AlertDialogTitleProps: UI.AlertDialogTitleProps;
  AlertDialogTriggerProps: UI.AlertDialogTriggerProps;
  AvatarFallbackProps: UI.AvatarFallbackProps;
  AvatarImageProps: UI.AvatarImageProps;
  AvatarRootProps: UI.AvatarRootProps;
  ButtonProps: UI.ButtonProps;
  CalendarRootProps: UI.CalendarRootProps;
  CalendarRootRangeProps: UI.CalendarRootRangeProps;
  CalendarRootSingleProps: UI.CalendarRootSingleProps;
  CalendarHeadingProps: UI.CalendarHeadingProps;
  CalendarPreviousProps: UI.CalendarPreviousProps;
  CalendarNextProps: UI.CalendarNextProps;
  CalendarGridProps: UI.CalendarGridProps;
  CalendarWeekdaysProps: UI.CalendarWeekdaysProps;
  CalendarMonthProps: UI.CalendarMonthProps;
  CalendarDaysProps: UI.CalendarDaysProps;
  CalendarDayProps: UI.CalendarDayProps;
  DatePickerRootProps: UI.DatePickerRootProps;
  DatePickerRootRangeProps: UI.DatePickerRootRangeProps;
  DatePickerRootSingleProps: UI.DatePickerRootSingleProps;
  DatePickerLabelProps: UI.DatePickerLabelProps;
  DatePickerInputProps: UI.DatePickerInputProps;
  DatePickerFormatProps: UI.DatePickerFormatProps;
  DatePickerValueProps: UI.DatePickerValueProps;
  DatePickerTriggerProps: UI.DatePickerTriggerProps;
  DatePickerPopupProps: UI.DatePickerPopupProps;
  DatePickerCalendarProps: UI.DatePickerCalendarProps;
  DateFieldRootProps: UI.DateFieldRootProps;
  DateFieldRootRangeProps: UI.DateFieldRootRangeProps;
  DateFieldRootSingleProps: UI.DateFieldRootSingleProps;
  DateFieldLabelProps: UI.DateFieldLabelProps;
  DateFieldInputProps: UI.DateFieldInputProps;
  DateFieldFormatProps: UI.DateFieldFormatProps;
  DateFieldValueProps: UI.DateFieldValueProps;
  CSPProviderProps: UI.CSPProviderProps;
  EventLogProviderProps: UI.EventLogProviderProps;
  CheckboxGroupItemProps: UI.CheckboxGroupItemProps;
  CheckboxGroupLabelProps: UI.CheckboxGroupLabelProps;
  CheckboxGroupParentProps: UI.CheckboxGroupParentProps;
  CheckboxGroupRootProps: UI.CheckboxGroupRootProps;
  CheckboxProps: UI.CheckboxProps;
  CollapsiblePanelProps: UI.CollapsiblePanelProps;
  CollapsibleRootProps: UI.CollapsibleRootProps;
  CollapsibleTriggerProps: UI.CollapsibleTriggerProps;
  ComboboxChipProps: UI.ComboboxChipProps;
  ComboboxChipRemoveProps: UI.ComboboxChipRemoveProps;
  ComboboxChipsProps: UI.ComboboxChipsProps;
  ComboboxClearProps: UI.ComboboxClearProps;
  ComboboxEmptyProps: UI.ComboboxEmptyProps;
  ComboboxGroupLabelProps: UI.ComboboxGroupLabelProps;
  ComboboxGroupProps: UI.ComboboxGroupProps;
  ComboboxInputProps: UI.ComboboxInputProps;
  ComboboxLabelProps: UI.ComboboxLabelProps;
  ComboboxListProps: UI.ComboboxListProps;
  ComboboxRootBaseProps: UI.ComboboxRootBaseProps;
  ComboboxRootMultipleProps: UI.ComboboxRootMultipleProps;
  ComboboxOptionProps: UI.ComboboxOptionProps;
  ComboboxPopupProps: UI.ComboboxPopupProps;
  ComboboxRootProps: UI.ComboboxRootProps;
  ComboboxRootSingleProps: UI.ComboboxRootSingleProps;
  ComboboxStatusProps: UI.ComboboxStatusProps;
  ComboboxTriggerProps: UI.ComboboxTriggerProps;
  DialogCloseProps: UI.DialogCloseProps;
  DialogDescriptionProps: UI.DialogDescriptionProps;
  DialogFormProps: UI.DialogFormProps;
  DialogPopupProps: UI.DialogPopupProps;
  DialogRootProps: UI.DialogRootProps;
  DialogTitleProps: UI.DialogTitleProps;
  DialogTriggerProps: UI.DialogTriggerProps;
  DrawerCloseProps: UI.DrawerCloseProps;
  DrawerDescriptionProps: UI.DrawerDescriptionProps;
  DrawerFormProps: UI.DrawerFormProps;
  DrawerPopupProps: UI.DrawerPopupProps;
  DrawerRootProps: UI.DrawerRootProps;
  DrawerTitleProps: UI.DrawerTitleProps;
  DrawerTriggerProps: UI.DrawerTriggerProps;
  FieldControlProps: UI.FieldControlProps;
  FieldDescriptionProps: UI.FieldDescriptionProps;
  FieldErrorProps: UI.FieldErrorProps;
  FieldLabelProps: UI.FieldLabelProps;
  FieldRootProps: UI.FieldRootProps;
  FormErrorProps: UI.FormErrorProps;
  FormRootProps: UI.FormRootProps;
  FormSubmitProps: UI.FormSubmitProps;
  HoverCardPopupProps: UI.HoverCardPopupProps;
  HoverCardRootProps: UI.HoverCardRootProps;
  HoverCardTriggerProps: UI.HoverCardTriggerProps;
  MenuCheckboxItemProps: UI.MenuCheckboxItemProps;
  MenuContextTriggerProps: UI.MenuContextTriggerProps;
  MenuGroupLabelProps: UI.MenuGroupLabelProps;
  MenuGroupProps: UI.MenuGroupProps;
  MenuItemProps: UI.MenuItemProps;
  MenuPopupProps: UI.MenuPopupProps;
  MenuRadioGroupProps: UI.MenuRadioGroupProps;
  MenuRadioItemProps: UI.MenuRadioItemProps;
  MenuRootProps: UI.MenuRootProps;
  MenuSeparatorProps: UI.MenuSeparatorProps;
  MenuSubmenuTriggerProps: UI.MenuSubmenuTriggerProps;
  MenuTriggerProps: UI.MenuTriggerProps;
  MenubarProps: UI.MenubarProps;
  MeterIndicatorProps: UI.MeterIndicatorProps;
  MeterLabelProps: UI.MeterLabelProps;
  MeterRootProps: UI.MeterRootProps;
  MeterTrackProps: UI.MeterTrackProps;
  MeterValueProps: UI.MeterValueProps;
  MultiSelectEmptyProps: UI.MultiSelectEmptyProps;
  MultiSelectGroupLabelProps: UI.MultiSelectGroupLabelProps;
  MultiSelectGroupProps: UI.MultiSelectGroupProps;
  MultiSelectLabelProps: UI.MultiSelectLabelProps;
  MultiSelectListProps: UI.MultiSelectListProps;
  MultiSelectOptionProps: UI.MultiSelectOptionProps;
  MultiSelectPopupProps: UI.MultiSelectPopupProps;
  MultiSelectRootProps: UI.MultiSelectRootProps;
  MultiSelectStatusProps: UI.MultiSelectStatusProps;
  MultiSelectTriggerProps: UI.MultiSelectTriggerProps;
  MultiSelectValueProps: UI.MultiSelectValueProps;
  ListboxEmptyProps: UI.ListboxEmptyProps;
  ListboxGroupLabelProps: UI.ListboxGroupLabelProps;
  ListboxGroupProps: UI.ListboxGroupProps;
  ListboxLabelProps: UI.ListboxLabelProps;
  ListboxListProps: UI.ListboxListProps;
  ListboxOptionProps: UI.ListboxOptionProps;
  ListboxRootProps: UI.ListboxRootProps;
  ListboxRootSingleProps: UI.ListboxRootSingleProps;
  ListboxRootMultipleProps: UI.ListboxRootMultipleProps;
  ListboxRootCommonProps: UI.ListboxRootCommonProps;
  ListboxStatusProps: UI.ListboxStatusProps;
  FileUploadRootProps: UI.FileUploadRootProps;
  FileUploadTriggerProps: UI.FileUploadTriggerProps;
  FileUploadDropZoneProps: UI.FileUploadDropZoneProps;
  FileUploadListProps: UI.FileUploadListProps;
  FileUploadItemProps: UI.FileUploadItemProps;
  FileUploadRemoveProps: UI.FileUploadRemoveProps;
  FileUploadRetryProps: UI.FileUploadRetryProps;
  FileUploadImageProps: UI.FileUploadImageProps;
  TagGroupRootProps: UI.TagGroupRootProps;
  TagGroupLabelProps: UI.TagGroupLabelProps;
  TagGroupListProps: UI.TagGroupListProps;
  TagGroupTagProps: UI.TagGroupTagProps;
  TagGroupRemoveProps: UI.TagGroupRemoveProps;
  TagGroupEmptyProps: UI.TagGroupEmptyProps;
  TreeRootProps: UI.TreeRootProps;
  TreeRootBaseProps: UI.TreeRootBaseProps;
  TreeRootNoneProps: UI.TreeRootNoneProps;
  TreeRootSingleProps: UI.TreeRootSingleProps;
  TreeRootMultipleProps: UI.TreeRootMultipleProps;
  TreeLabelProps: UI.TreeLabelProps;
  TreeListProps: UI.TreeListProps;
  TreeItemProps: UI.TreeItemProps;
  TreeRowProps: UI.TreeRowProps;
  TreeIndicatorProps: UI.TreeIndicatorProps;
  TreeGroupProps: UI.TreeGroupProps;
  TreeStatusProps: UI.TreeStatusProps;
  TreeEmptyProps: UI.TreeEmptyProps;
  GridRootProps: UI.GridRootProps;
  GridRootBaseProps: UI.GridRootBaseProps;
  GridRootNoneProps: UI.GridRootNoneProps;
  GridRootSingleProps: UI.GridRootSingleProps;
  GridRootMultipleProps: UI.GridRootMultipleProps;
  GridTableProps: UI.GridTableProps;
  GridCaptionProps: UI.GridCaptionProps;
  GridSectionProps: UI.GridSectionProps;
  GridRowProps: UI.GridRowProps;
  GridColumnHeaderProps: UI.GridColumnHeaderProps;
  GridRowHeaderProps: UI.GridRowHeaderProps;
  GridCellProps: UI.GridCellProps;
  GridSortTriggerProps: UI.GridSortTriggerProps;
  GridSelectRowProps: UI.GridSelectRowProps;
  GridSelectAllProps: UI.GridSelectAllProps;
  GridStatusProps: UI.GridStatusProps;
  GridEmptyProps: UI.GridEmptyProps;
  NavigationMenuItemProps: UI.NavigationMenuItemProps;
  NavigationMenuLinkProps: UI.NavigationMenuLinkProps;
  NavigationMenuListProps: UI.NavigationMenuListProps;
  NavigationMenuPopupProps: UI.NavigationMenuPopupProps;
  NavigationMenuRootProps: UI.NavigationMenuRootProps;
  NavigationMenuTriggerProps: UI.NavigationMenuTriggerProps;
  NumberFieldDecrementProps: UI.NumberFieldDecrementProps;
  NumberFieldIncrementProps: UI.NumberFieldIncrementProps;
  NumberFieldInputProps: UI.NumberFieldInputProps;
  NumberFieldLabelProps: UI.NumberFieldLabelProps;
  NumberFieldRootProps: UI.NumberFieldRootProps;
  OTPFieldInputProps: UI.OTPFieldInputProps;
  OTPFieldRootProps: UI.OTPFieldRootProps;
  OTPFieldSlotProps: UI.OTPFieldSlotProps;
  PopoverCloseProps: UI.PopoverCloseProps;
  PopoverDescriptionProps: UI.PopoverDescriptionProps;
  PopoverInterestTriggerProps: UI.PopoverInterestTriggerProps;
  PopoverPopupProps: UI.PopoverPopupProps;
  PopoverRootProps: UI.PopoverRootProps;
  PopoverTitleProps: UI.PopoverTitleProps;
  PopoverTriggerProps: UI.PopoverTriggerProps;
  ProgressIndicatorProps: UI.ProgressIndicatorProps;
  ProgressLabelProps: UI.ProgressLabelProps;
  ProgressRootProps: UI.ProgressRootProps;
  ProgressTrackProps: UI.ProgressTrackProps;
  ProgressValueProps: UI.ProgressValueProps;
  RadioGroupItemProps: UI.RadioGroupItemProps;
  RadioGroupLabelProps: UI.RadioGroupLabelProps;
  RadioGroupRootProps: UI.RadioGroupRootProps;
  SelectGroupLabelProps: UI.SelectGroupLabelProps;
  SelectGroupProps: UI.SelectGroupProps;
  SelectOptionProps: UI.SelectOptionProps;
  SelectRootProps: UI.SelectRootProps;
  SelectSeparatorProps: UI.SelectSeparatorProps;
  SelectTriggerProps: UI.SelectTriggerProps;
  SelectValueProps: UI.SelectValueProps;
  SeparatorProps: UI.SeparatorProps;
  SliderIndicatorProps: UI.SliderIndicatorProps;
  SliderLabelProps: UI.SliderLabelProps;
  SliderRootProps: UI.SliderRootProps;
  SliderThumbProps: UI.SliderThumbProps;
  SliderTrackProps: UI.SliderTrackProps;
  SliderValueProps: UI.SliderValueProps;
  SwitchProps: UI.SwitchProps;
  TabsIndicatorProps: UI.TabsIndicatorProps;
  TabsListProps: UI.TabsListProps;
  TabsPanelProps: UI.TabsPanelProps;
  TabsRootProps: UI.TabsRootProps;
  TabsTabProps: UI.TabsTabProps;
  TextFieldProps: UI.TextFieldProps;
  ToastActionProps: UI.ToastActionProps;
  ToastCloseProps: UI.ToastCloseProps;
  ToastDescriptionProps: UI.ToastDescriptionProps;
  ToastRootProps: UI.ToastRootProps;
  ToastTitleProps: UI.ToastTitleProps;
  ToastViewportProps: UI.ToastViewportProps;
  ToggleGroupItemProps: UI.ToggleGroupItemProps;
  ToggleGroupRootBaseProps: UI.ToggleGroupRootBaseProps;
  ToggleGroupRootExclusiveProps: UI.ToggleGroupRootExclusiveProps;
  ToggleGroupRootMultipleProps: UI.ToggleGroupRootMultipleProps;
  ToggleGroupRootProps: UI.ToggleGroupRootProps;
  ToggleProps: UI.ToggleProps;
  ToolbarRootProps: UI.ToolbarRootProps;
  ToolbarSeparatorProps: UI.ToolbarSeparatorProps;
  TooltipArrowProps: UI.TooltipArrowProps;
  TooltipPopupProps: UI.TooltipPopupProps;
  TooltipRootProps: UI.TooltipRootProps;
  TooltipTriggerProps: UI.TooltipTriggerProps;
};

const listedKeys = {
  ActionErrorProviderProps: true,
  ExclusiveActionsProps: true,
  AccordionItemProps: true,
  AccordionPanelProps: true,
  AccordionRootBaseProps: true,
  AccordionRootExclusiveProps: true,
  AccordionRootMultipleProps: true,
  AccordionRootProps: true,
  AccordionTriggerProps: true,
  AlertDialogActionProps: true,
  AlertDialogCancelProps: true,
  AlertDialogDescriptionProps: true,
  AlertDialogFormProps: true,
  AlertDialogPopupProps: true,
  AlertDialogRootProps: true,
  AlertDialogTitleProps: true,
  AlertDialogTriggerProps: true,
  AvatarFallbackProps: true,
  AvatarImageProps: true,
  AvatarRootProps: true,
  ButtonProps: true,
  CalendarRootProps: true,
  CalendarRootRangeProps: true,
  CalendarRootSingleProps: true,
  CalendarHeadingProps: true,
  CalendarPreviousProps: true,
  CalendarNextProps: true,
  CalendarGridProps: true,
  CalendarWeekdaysProps: true,
  CalendarMonthProps: true,
  CalendarDaysProps: true,
  CalendarDayProps: true,
  DatePickerRootProps: true,
  DatePickerRootRangeProps: true,
  DatePickerRootSingleProps: true,
  DatePickerLabelProps: true,
  DatePickerInputProps: true,
  DatePickerFormatProps: true,
  DatePickerValueProps: true,
  DatePickerTriggerProps: true,
  DatePickerPopupProps: true,
  DatePickerCalendarProps: true,
  DateFieldRootProps: true,
  DateFieldRootRangeProps: true,
  DateFieldRootSingleProps: true,
  DateFieldLabelProps: true,
  DateFieldInputProps: true,
  DateFieldFormatProps: true,
  DateFieldValueProps: true,
  CSPProviderProps: true,
  EventLogProviderProps: true,
  CheckboxGroupItemProps: true,
  CheckboxGroupLabelProps: true,
  CheckboxGroupParentProps: true,
  CheckboxGroupRootProps: true,
  CheckboxProps: true,
  CollapsiblePanelProps: true,
  CollapsibleRootProps: true,
  CollapsibleTriggerProps: true,
  ComboboxChipProps: true,
  ComboboxChipRemoveProps: true,
  ComboboxChipsProps: true,
  ComboboxClearProps: true,
  ComboboxEmptyProps: true,
  ComboboxGroupLabelProps: true,
  ComboboxGroupProps: true,
  ComboboxInputProps: true,
  ComboboxLabelProps: true,
  ComboboxListProps: true,
  ComboboxRootBaseProps: true,
  ComboboxRootMultipleProps: true,
  ComboboxOptionProps: true,
  ComboboxPopupProps: true,
  ComboboxRootProps: true,
  ComboboxRootSingleProps: true,
  ComboboxStatusProps: true,
  ComboboxTriggerProps: true,
  DialogCloseProps: true,
  DialogDescriptionProps: true,
  DialogFormProps: true,
  DialogPopupProps: true,
  DialogRootProps: true,
  DialogTitleProps: true,
  DialogTriggerProps: true,
  DrawerCloseProps: true,
  DrawerDescriptionProps: true,
  DrawerFormProps: true,
  DrawerPopupProps: true,
  DrawerRootProps: true,
  DrawerTitleProps: true,
  DrawerTriggerProps: true,
  FieldControlProps: true,
  FieldDescriptionProps: true,
  FieldErrorProps: true,
  FieldLabelProps: true,
  FieldRootProps: true,
  FormErrorProps: true,
  FormRootProps: true,
  FormSubmitProps: true,
  HoverCardPopupProps: true,
  HoverCardRootProps: true,
  HoverCardTriggerProps: true,
  MenuCheckboxItemProps: true,
  MenuContextTriggerProps: true,
  MenuGroupLabelProps: true,
  MenuGroupProps: true,
  MenuItemProps: true,
  MenuPopupProps: true,
  MenuRadioGroupProps: true,
  MenuRadioItemProps: true,
  MenuRootProps: true,
  MenuSeparatorProps: true,
  MenuSubmenuTriggerProps: true,
  MenuTriggerProps: true,
  MenubarProps: true,
  MeterIndicatorProps: true,
  MeterLabelProps: true,
  MeterRootProps: true,
  MeterTrackProps: true,
  MeterValueProps: true,
  MultiSelectEmptyProps: true,
  MultiSelectGroupLabelProps: true,
  MultiSelectGroupProps: true,
  MultiSelectLabelProps: true,
  MultiSelectListProps: true,
  MultiSelectOptionProps: true,
  MultiSelectPopupProps: true,
  MultiSelectRootProps: true,
  MultiSelectStatusProps: true,
  MultiSelectTriggerProps: true,
  MultiSelectValueProps: true,
  ListboxEmptyProps: true,
  ListboxGroupLabelProps: true,
  ListboxGroupProps: true,
  ListboxLabelProps: true,
  ListboxListProps: true,
  ListboxOptionProps: true,
  ListboxRootProps: true,
  ListboxRootSingleProps: true,
  ListboxRootMultipleProps: true,
  ListboxRootCommonProps: true,
  ListboxStatusProps: true,
  FileUploadRootProps: true,
  FileUploadTriggerProps: true,
  FileUploadDropZoneProps: true,
  FileUploadListProps: true,
  FileUploadItemProps: true,
  FileUploadRemoveProps: true,
  FileUploadRetryProps: true,
  FileUploadImageProps: true,
  TagGroupRootProps: true,
  TagGroupLabelProps: true,
  TagGroupListProps: true,
  TagGroupTagProps: true,
  TagGroupRemoveProps: true,
  TagGroupEmptyProps: true,
  TreeRootProps: true,
  TreeRootBaseProps: true,
  TreeRootNoneProps: true,
  TreeRootSingleProps: true,
  TreeRootMultipleProps: true,
  TreeLabelProps: true,
  TreeListProps: true,
  TreeItemProps: true,
  TreeRowProps: true,
  TreeIndicatorProps: true,
  TreeGroupProps: true,
  TreeStatusProps: true,
  TreeEmptyProps: true,
  GridRootProps: true,
  GridRootBaseProps: true,
  GridRootNoneProps: true,
  GridRootSingleProps: true,
  GridRootMultipleProps: true,
  GridTableProps: true,
  GridCaptionProps: true,
  GridSectionProps: true,
  GridRowProps: true,
  GridColumnHeaderProps: true,
  GridRowHeaderProps: true,
  GridCellProps: true,
  GridSortTriggerProps: true,
  GridSelectRowProps: true,
  GridSelectAllProps: true,
  GridStatusProps: true,
  GridEmptyProps: true,
  NavigationMenuItemProps: true,
  NavigationMenuLinkProps: true,
  NavigationMenuListProps: true,
  NavigationMenuPopupProps: true,
  NavigationMenuRootProps: true,
  NavigationMenuTriggerProps: true,
  NumberFieldDecrementProps: true,
  NumberFieldIncrementProps: true,
  NumberFieldInputProps: true,
  NumberFieldLabelProps: true,
  NumberFieldRootProps: true,
  OTPFieldInputProps: true,
  OTPFieldRootProps: true,
  OTPFieldSlotProps: true,
  PopoverCloseProps: true,
  PopoverDescriptionProps: true,
  PopoverInterestTriggerProps: true,
  PopoverPopupProps: true,
  PopoverRootProps: true,
  PopoverTitleProps: true,
  PopoverTriggerProps: true,
  ProgressIndicatorProps: true,
  ProgressLabelProps: true,
  ProgressRootProps: true,
  ProgressTrackProps: true,
  ProgressValueProps: true,
  RadioGroupItemProps: true,
  RadioGroupLabelProps: true,
  RadioGroupRootProps: true,
  SelectGroupLabelProps: true,
  SelectGroupProps: true,
  SelectOptionProps: true,
  SelectRootProps: true,
  SelectSeparatorProps: true,
  SelectTriggerProps: true,
  SelectValueProps: true,
  SeparatorProps: true,
  SliderIndicatorProps: true,
  SliderLabelProps: true,
  SliderRootProps: true,
  SliderThumbProps: true,
  SliderTrackProps: true,
  SliderValueProps: true,
  SwitchProps: true,
  TabsIndicatorProps: true,
  TabsListProps: true,
  TabsPanelProps: true,
  TabsRootProps: true,
  TabsTabProps: true,
  TextFieldProps: true,
  ToastActionProps: true,
  ToastCloseProps: true,
  ToastDescriptionProps: true,
  ToastRootProps: true,
  ToastTitleProps: true,
  ToastViewportProps: true,
  ToggleGroupItemProps: true,
  ToggleGroupRootBaseProps: true,
  ToggleGroupRootExclusiveProps: true,
  ToggleGroupRootMultipleProps: true,
  ToggleGroupRootProps: true,
  ToggleProps: true,
  ToolbarRootProps: true,
  ToolbarSeparatorProps: true,
  TooltipArrowProps: true,
  TooltipPopupProps: true,
  TooltipRootProps: true,
  TooltipTriggerProps: true,
} as const satisfies Record<keyof PublicProps, true>;
const listed = Object.keys(listedKeys);

/** Per Props type, the offending keys; a failure names both (types with none are dropped). */
type Offenders = {
  [
    K in keyof PublicProps as [NonTransitionActionKeys<PublicProps[K]>] extends [never] ? never : K
  ]: NonTransitionActionKeys<PublicProps[K]>;
};
type OwnHandlers = { [K in keyof PublicProps]: OwnHandlerKeys<PublicProps[K]> }[keyof PublicProps];

/** The last parameter of each function member (an action's or a handler's `details`). */
type LastParameter<F> = F extends (...args: infer A) => unknown
  ? A extends readonly [...unknown[], infer L]
    ? L
    : never
  : never;

/**
 * Action keys whose `details` lacks `reject` (conventions 2.4.1). Form actions are excluded: they
 * receive `FormData` and no `details` (2.7).
 */
type KeysWithoutReject<P> = {
  [K in ActionKeys<P>]-?: LastParameter<FunctionPart<P[K]>> extends infer D
    ? [D] extends [FormData]
      ? never
      : [D] extends [UI.Rejectable]
        ? never
        : K
    : never;
}[ActionKeys<P>];
type WithoutReject = {
  [
    K in keyof PublicProps as [KeysWithoutReject<PublicProps[K]>] extends [never] ? never : K
  ]: KeysWithoutReject<PublicProps[K]>;
};
/** Own `on*` keys whose `details` has `reject` (a handler reports a fact: none may). */
type HandlersWithReject = {
  [K in keyof PublicProps]: {
    [H in OwnHandlerKeys<PublicProps[K]>]-?: "reject" extends keyof LastParameter<
      FunctionPart<PublicProps[K][H]>
    >
      ? H
      : never;
  }[OwnHandlerKeys<PublicProps[K]>];
}[keyof PublicProps];

describe("action naming (conventions 10.1)", () => {
  it("the guard types catch an urgent handler named as an action, and own `on*` keys", () => {
    expectTypeOf<
      NonTransitionActionKeys<{
        inputValueChangeAction?: UI.UrgentChangeHandler<string>;
        valueChangeAction?: UI.ChangeAction<string>;
        action?: string | ((formData: FormData) => unknown);
        formAction?: ButtonHTMLAttributes<HTMLButtonElement>["formAction"];
        labelAction?: string;
        mixedAction?: UI.ChangeAction<string> | ((next: string) => void);
      }>
    >().toEqualTypeOf<"inputValueChangeAction" | "labelAction" | "mixedAction">();
    // A DOM name with the library's own type is the library's: `formAction` here, `onClose` below.
    expectTypeOf<
      NonTransitionActionKeys<{ formAction?: UI.UrgentChangeHandler<string> }>
    >().toEqualTypeOf<"formAction">();
    expectTypeOf<
      OwnHandlerKeys<{
        onValueChange?: () => void;
        onClick?: DOMAttributes<HTMLButtonElement>["onClick"];
        onCancel?: DialogHTMLAttributes<HTMLDialogElement>["onCancel"];
        onClose?: (reason: string) => void;
      }>
    >().toEqualTypeOf<"onValueChange" | "onClose">();
  });

  it("every `action` / `…Action` prop is a transition action", () => {
    expectTypeOf<Offenders>().toEqualTypeOf<{}>();
  });

  it("the library's own `on*` props are the handlers of conventions 2.1 (#148)", () => {
    expectTypeOf<OwnHandlers>().toEqualTypeOf<
      "onError" | "onEvent" | "onInputValueChange" | "onMonthChange" | "onValueChange"
    >();
    expectTypeOf<UI.ComboboxRootProps["onInputValueChange"]>().toEqualTypeOf<
      UI.UrgentChangeHandler<string, UI.ComboboxInputValueChangeDetails> | undefined
    >();
    // The text of an OTPField (#171): only its Root has `onValueChange`.
    type WithValueChange = {
      [K in keyof PublicProps]: "onValueChange" extends OwnHandlerKeys<PublicProps[K]> ? K : never;
    }[keyof PublicProps];
    expectTypeOf<WithValueChange>().toEqualTypeOf<"OTPFieldRootProps">();
    // The shown month of a Calendar (#356): urgent, not awaited.
    type WithMonthChange = {
      [K in keyof PublicProps]: "onMonthChange" extends OwnHandlerKeys<PublicProps[K]> ? K : never;
    }[keyof PublicProps];
    expectTypeOf<WithMonthChange>().toEqualTypeOf<
      | "CalendarRootProps"
      | "CalendarRootRangeProps"
      | "CalendarRootSingleProps"
      | "DatePickerCalendarProps"
    >();
    // The event log (#288, conventions 16.1): only its provider has `onEvent`.
    type WithEvent = {
      [K in keyof PublicProps]: "onEvent" extends OwnHandlerKeys<PublicProps[K]> ? K : never;
    }[keyof PublicProps];
    expectTypeOf<WithEvent>().toEqualTypeOf<"EventLogProviderProps">();
    type WithError = {
      [K in keyof PublicProps]: "onError" extends OwnHandlerKeys<PublicProps[K]> ? K : never;
    }[keyof PublicProps];
    expectTypeOf<WithError>().toEqualTypeOf<"ActionErrorProviderProps">();
    expectTypeOf<UI.EventLogProviderProps["onEvent"]>().toEqualTypeOf<
      ((entry: UI.EventLogEntry) => void) | undefined
    >();
    expectTypeOf<UI.OTPFieldRootProps["onValueChange"]>().toEqualTypeOf<
      UI.UrgentChangeHandler<string, UI.OTPFieldValueChangeDetails> | undefined
    >();
    // An overlay's `open` has one callback, `openChangeAction` (conventions 2.1).
  });

  // #207 (conventions 2.4.1): `Details & Rejectable` on every action prop, never on a handler.
  it("every action prop's `details` has `reject`; no handler's does", () => {
    // The guard's self-test: a planted action without `reject` is caught, a form action is not.
    expectTypeOf<
      KeysWithoutReject<{
        plainAction?: UI.Action<[details: UI.ActionDetails]>;
        valueChangeAction?: UI.ChangeAction<string>;
        action?: string | ((formData: FormData) => unknown);
      }>
    >().toEqualTypeOf<"plainAction">();
    expectTypeOf<WithoutReject>().toEqualTypeOf<{}>();
    expectTypeOf<HandlersWithReject>().toEqualTypeOf<never>();
    expectTypeOf<UI.ToastActionOptions["action"]>().parameter(0).toHaveProperty("reject");
    expectTypeOf<NonNullable<UI.ToastOptions["onClose"]>>()
      .parameter(0)
      .not.toHaveProperty("reject");
    // The named details types stay without it: handlers share them (conventions 9.4).
    expectTypeOf<UI.SwitchCheckedChangeDetails>().not.toHaveProperty("reject");
    expectTypeOf<UI.ButtonActionDetails>().not.toHaveProperty("reject");
    // A function written apart from the JSX annotates `Details & Rejectable`.
    const standalone = async (
      _next: boolean,
      details: UI.SwitchCheckedChangeDetails & UI.Rejectable,
    ) => {
      details.reject();
    };
    expectTypeOf(standalone).toExtend<NonNullable<UI.SwitchProps["checkedChangeAction"]>>();
  });

  it("a toast's close callback is the `onClose` handler, not an action (#148)", () => {
    expectTypeOf<UI.ToastOptions["onClose"]>().toEqualTypeOf<
      UI.UrgentHandler<UI.ToastCloseDetails> | undefined
    >();
    expectTypeOf<UI.ToastOptions>().not.toHaveProperty("closeAction");
  });

  it("lists every Props type exported from src/index.ts", () => {
    const index = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), "../index.ts"),
      "utf8",
    );
    const exported = new Set(index.match(/\b\w+Props\b/g));
    expect(exported).toEqual(new Set(listed));
  });
});
