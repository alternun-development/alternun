import React from 'react';
import { Building2, FolderKanban, Globe, ShieldCheck, X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTranslation } from '../i18n/useAppTranslation';
import type { AdminAccessScope } from '../../utils/adminAccess';
import { sortRoles } from './RoleChips';
import type { RoleAccessModalProps } from './RoleAccessModal.types';

// Roles that reach every project and enterprise, with no membership behind them.
const GLOBAL_ROLES = new Set(['platform_owner', 'internal_admin', 'moderator']);

function enterpriseLabel(scope: AdminAccessScope): string {
  return scope.enterpriseName ?? scope.enterpriseSlug ?? scope.enterpriseId;
}

function projectLabel(scope: AdminAccessScope): string {
  return scope.projectName ?? scope.projectSlug ?? scope.projectId ?? '';
}

/** One row per enterprise or project of a role, without repeats; enterprises first. */
function scopesOf(role: string, scopes: readonly AdminAccessScope[]): AdminAccessScope[] {
  const seen = new Set<string>();
  return scopes
    .filter((scope) => scope.role === role)
    .filter((scope) => {
      const key = `${scope.enterpriseId}:${scope.projectId ?? ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => Number(a.projectId !== null) - Number(b.projectId !== null));
}

/** Where the person has each role: the enterprises and projects their memberships cover. */
export function RoleAccessModal({
  visible,
  roles,
  scopes,
  colors,
  onClose,
}: RoleAccessModalProps): React.JSX.Element {
  const { t } = useAppTranslation('mobile');

  const row = (
    key: string,
    icon: React.JSX.Element,
    title: string,
    detail: string
  ): React.JSX.Element => (
    <View key={key} style={[styles.row, { borderColor: colors.border }]}>
      {icon}
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.rowDetail, { color: colors.muted }]}>{detail}</Text>
      </View>
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType='fade' onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole='button'>
        <Pressable
          testID='role-access-modal'
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => undefined}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>
              {t('profile.roles.accessTitle', undefined, 'Where you have access')}
            </Text>
            <Pressable
              testID='role-access-close'
              accessibilityRole='button'
              accessibilityLabel={t('profile.roles.close', undefined, 'Close')}
              onPress={onClose}
              hitSlop={10}
            >
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body}>
            {sortRoles(roles).map((role) => {
              const items = scopesOf(role, scopes);
              return (
                <View key={role} testID={`role-access-${role}`} style={styles.section}>
                  <View
                    style={[
                      styles.chip,
                      { borderColor: `${colors.accent}55`, backgroundColor: `${colors.accent}14` },
                    ]}
                  >
                    <ShieldCheck size={12} color={colors.accent} />
                    <Text style={[styles.chipLabel, { color: colors.accent }]}>
                      {t(`profile.roles.labels.${role}`, undefined, role)}
                    </Text>
                  </View>
                  {items.length === 0
                    ? GLOBAL_ROLES.has(role)
                      ? row(
                          'global',
                          <Globe size={18} color={colors.accent} />,
                          t('profile.roles.globalAccess', undefined, 'Every project and company'),
                          t('profile.roles.globalAccessDetail', undefined, 'Alternun-wide role')
                        )
                      : row(
                          'none',
                          <FolderKanban size={18} color={colors.muted} />,
                          t('profile.roles.noScopes', undefined, 'No projects assigned yet'),
                          t(
                            'profile.roles.noScopesDetail',
                            undefined,
                            'A project or company admin assigns them.'
                          )
                        )
                    : items.map((scope) =>
                        scope.projectId === null
                          ? row(
                              `${scope.enterpriseId}:`,
                              <Building2 size={18} color={colors.accent} />,
                              enterpriseLabel(scope),
                              t(
                                'profile.roles.wholeEnterprise',
                                undefined,
                                'The whole company and its projects'
                              )
                            )
                          : row(
                              `${scope.enterpriseId}:${scope.projectId}`,
                              <FolderKanban size={18} color={colors.accent} />,
                              projectLabel(scope),
                              enterpriseLabel(scope)
                            )
                      )}
                </View>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '80%',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  title: { fontSize: 17, fontWeight: '800' },
  body: { paddingHorizontal: 18, paddingBottom: 6, gap: 16 },
  section: { gap: 8 },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipLabel: { fontSize: 12, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  rowDetail: { fontSize: 12 },
});
