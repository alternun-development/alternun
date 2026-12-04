import type React from 'react';
import type { TextInputProps } from 'react-native';

export interface FormFieldProps {
  /** Always shown above the field; also the input's accessible name. */
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
  editable?: boolean;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoComplete?: TextInputProps['autoComplete'];
  maxLength?: number;
  onSubmitEditing?: () => void;
  /** Icon on the left, like the sign-in fields. */
  icon?: React.ReactNode;
  /** Error under the field; also tints its border. */
  error?: string | null;
  /** Help under the field when there is no error. */
  hint?: string | null;
  testID?: string;
}

export interface FormChoiceOption {
  id: string;
  title: string;
  /** Second line, e.g. the hotel of a medal. */
  subtitle?: string | null;
  /** Last line in bold, e.g. "+1 Airs por noche". */
  note?: string | null;
  /** Drawn above the text, e.g. the medal. */
  icon?: React.ReactNode;
}

export interface FormChoiceGroupProps {
  /** Shown above the choices, like a field label; also the group's accessible name. */
  label: string;
  options: readonly FormChoiceOption[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** Help under the choices. */
  hint?: string | null;
  disabled?: boolean;
  /** Each choice gets `${testID}-${option.id || 'none'}`. */
  testID?: string;
}
