import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@alternun/ui';
import { FORM_LABEL_STYLE, FORM_NOTE_STYLE } from './FormField';
import type { FormChoiceGroupProps } from './FormField.types';

/**
 * A single choice among a few options, with the look of the form fields: the label above, small
 * filled cards (picture, name, detail and a bold note, like the medals at the desk), and the
 * accent border on the selected one.
 */
export function FormChoiceGroup({
  label,
  options,
  selected,
  onSelect,
  hint,
  disabled = false,
  testID,
}: FormChoiceGroupProps): React.JSX.Element {
  const { theme } = useTheme();
  return (
    <View style={styles.group} accessibilityRole='radiogroup' accessibilityLabel={label}>
      <Text
        accessibilityElementsHidden
        importantForAccessibility='no'
        style={[
          FORM_LABEL_STYLE,
          { color: selected !== null ? theme.accent : theme.textSecondary },
        ]}
      >
        {label}
      </Text>
      <View style={styles.options}>
        {options.map((option) => {
          const isSelected = option.id === selected;
          return (
            <Pressable
              key={option.id || 'none'}
              testID={testID ? `${testID}-${option.id || 'none'}` : undefined}
              accessibilityRole='radio'
              accessibilityState={{ selected: isSelected, disabled }}
              accessibilityLabel={[option.title, option.subtitle, option.note]
                .filter(Boolean)
                .join(' · ')}
              disabled={disabled}
              onPress={() => onSelect(option.id)}
              style={[
                styles.option,
                {
                  backgroundColor: theme.inputBg,
                  borderColor: isSelected ? theme.inputBorderFocus : theme.inputBorder,
                },
                isSelected && styles.optionSelected,
                disabled && styles.disabled,
              ]}
            >
              {option.icon ? <View style={styles.icon}>{option.icon}</View> : null}
              <Text numberOfLines={2} style={[styles.title, { color: theme.textPrimary }]}>
                {option.title}
              </Text>
              {option.subtitle ? (
                <Text numberOfLines={2} style={[styles.subtitle, { color: theme.textSecondary }]}>
                  {option.subtitle}
                </Text>
              ) : null}
              {option.note ? (
                <Text
                  numberOfLines={1}
                  style={[styles.note, { color: isSelected ? theme.accent : theme.textPrimary }]}
                >
                  {option.note}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {hint ? <Text style={[FORM_NOTE_STYLE, { color: theme.textSecondary }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 4 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    width: 128,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
  },
  optionSelected: { borderWidth: 2, padding: 9 },
  disabled: { opacity: 0.6 },
  icon: { alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  title: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  subtitle: { fontSize: 11, textAlign: 'center' },
  note: { fontSize: 12, fontWeight: '800', textAlign: 'center' },
});
