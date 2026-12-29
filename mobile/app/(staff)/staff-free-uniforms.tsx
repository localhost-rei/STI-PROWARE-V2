import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronRight, Gift, PackageCheck, Plus, Search, SearchX, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import LoadError from '@/components/LoadError';
import { SkeletonCards } from '@/components/PageState';
import UnderlineTabs from '@/components/UnderlineTabs';
import { formatDate } from '@/lib/format';
import type { FreeUniformGroupRow, FreeUniformTab } from '@/lib/types';
import { usePagedList } from '@/lib/use-paged-list';

const NAVY = '#0b1f4d';
const GREEN = '#047857';
const AMBER = '#b45309';

/** Groups shown at a time; Show more adds as many again. */
const STEP = 5;

const TABS: { key: FreeUniformTab; label: string; empty: { icon: LucideIcon; title: string; line: string } }[] = [
    {
        key: 'all',
        label: 'All Groups',
        empty: { icon: Gift, title: 'No groups yet', line: 'Groups of students who enrolled together show here once recorded.' },
    },
    {
        key: 'still_to_give',
        label: 'Pending',
        empty: { icon: PackageCheck, title: 'Nothing pending', line: 'Every student got the whole set.' },
    },
    {
        key: 'given',
        label: 'All Given',
        empty: { icon: PackageCheck, title: 'No group got every set yet', line: 'Groups show here once every student got the whole set.' },
    },
];

type Extra = { total: number; counts: Record<FreeUniformTab, number>; summary: { students: number; still_to_give: number } };

const students = (count: number): string => `${count.toLocaleString('en-PH')} ${count === 1 ? 'student' : 'students'}`;
const groups = (count: number): string => `${count.toLocaleString('en-PH')} ${count === 1 ? 'group' : 'groups'}`;

/**
 * The Specialist's Free Uniforms on the phone (29 Dec 2026, the user's
 * design A), the website's page: the navy top with Back and the search by a
 * student's name or Enrollment Form #; underlined tabs All Groups | Pending
 * | All Given with their counts; the groups newest first, 5 at a time, then
 * Show more; Record a Group at the bottom. Tapping a group opens its
 * students and Give Now. Opened from the Dashboard's Free Uniforms row.
 */
export default function StaffFreeUniformsScreen() {
    const insets = useSafeAreaInsets();
    const params = useLocalSearchParams<{ tab?: string }>();
    const tab: FreeUniformTab = TABS.some((option) => option.key === params.tab) ? (params.tab as FreeUniformTab) : 'all';
    const chosen = TABS.find((option) => option.key === tab) ?? TABS[0];
    const [searchText, setSearchText] = useState('');
    const [search, setSearch] = useState('');
    const [shown, setShown] = useState(STEP);
    const [refreshing, setRefreshing] = useState(false);
    const list = useRef<ScrollView>(null);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchText.trim()), 400);

        return () => clearTimeout(timer);
    }, [searchText]);

    const query = new URLSearchParams({ show: tab });

    if (search !== '') {
        query.set('search', search);
    }

    const groupList = usePagedList<FreeUniformGroupRow, Extra>(`/specialist/free-uniforms?${query.toString()}`);
    const { reload } = groupList;

    // Another tab or search starts again at the top, with the first 5.
    useEffect(() => {
        setShown(STEP);
        list.current?.scrollTo({ y: 0, animated: false });
    }, [tab, search]);

    // Coming back (after Give Now or Record a Group) loads again.
    useFocusEffect(
        useCallback(() => {
            void reload();
        }, [reload]),
    );

    const pullToRefresh = async (): Promise<void> => {
        setRefreshing(true);
        await reload();
        setRefreshing(false);
    };

    const counts = groupList.extra?.counts;
    const total = groupList.extra?.total ?? 0;
    const waiting = groupList.extra?.summary.still_to_give ?? 0;
    const rowCount = groupList.items?.length ?? 0;
    const firstLoad = groupList.items === null;

    const showMore = (): void => {
        if (shown + STEP > rowCount) {
            void groupList.loadMore();
        }

        setShown((current) => current + STEP);
    };

    const caption =
        tab === 'still_to_give'
            ? `${groups(total)} · ${students(waiting)} waiting for a piece`
            : tab === 'given'
              ? `${groups(total)} · every set given`
              : `${groups(total)} · newest first`;

    return (
        <View className="flex-1 bg-page">
            <StatusBar style="light" />
            {/* The navy top: Back, the title and the search. */}
            <View style={{ backgroundColor: NAVY, paddingTop: insets.top + 8 }} className="px-4 pb-4">
                <View className="flex-row items-center gap-3">
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : router.replace('/todo'))}
                        accessibilityRole="button"
                        accessibilityLabel="Back"
                        hitSlop={6}
                        className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
                        style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                    >
                        <ArrowLeft size={20} color="#ffffff" />
                    </Pressable>
                    <Text className="font-sans-bold text-[22px] text-white">Free Uniforms</Text>
                </View>

                <View className="mt-3.5 h-[50px] flex-row items-center gap-2.5 rounded-[14px] bg-white px-3.5">
                    <Search size={19} color="#94a3b8" />
                    <TextInput
                        value={searchText}
                        onChangeText={setSearchText}
                        maxLength={120}
                        placeholder="Name or form #"
                        placeholderTextColor="#94a3b8"
                        autoCorrect={false}
                        returnKeyType="search"
                        accessibilityLabel="Search a student's name or Enrollment Form #"
                        className="h-[50px] flex-1 font-sans-semibold text-[15.5px] text-slate-900"
                    />
                    {searchText !== '' && (
                        <Pressable
                            onPress={() => setSearchText('')}
                            accessibilityRole="button"
                            accessibilityLabel="Clear the search"
                            hitSlop={8}
                            className="h-[26px] w-[26px] items-center justify-center rounded-full bg-slate-200 active:bg-slate-300"
                        >
                            <X size={15} color="#475569" />
                        </Pressable>
                    )}
                </View>
            </View>

            <UnderlineTabs
                slide
                tabs={TABS.map((option) => ({ key: option.key, label: option.label, count: counts?.[option.key] }))}
                chosen={tab}
                onChoose={(next) => router.setParams({ tab: next })}
            />

            <ScrollView
                ref={list}
                className="flex-1"
                contentContainerStyle={{ padding: 14, paddingBottom: 24, gap: 9 }}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} />}
            >
                {groupList.error ? <LoadError message={groupList.error} onRetry={groupList.reload} compact={!firstLoad} /> : null}

                {firstLoad ? (
                    groupList.error ? null : (
                        <SkeletonCards />
                    )
                ) : rowCount === 0 ? (
                    search !== '' ? (
                        <Empty icon={SearchX} title={`No students match "${search}"`} line="Search a student's name or Enrollment Form #." />
                    ) : (
                        <Empty icon={chosen.empty.icon} title={chosen.empty.title} line={chosen.empty.line} />
                    )
                ) : (
                    <View className="gap-[9px]" style={{ opacity: groupList.loading && !refreshing ? 0.6 : 1 }}>
                        <Text className="mx-0.5 font-sans-bold text-xs uppercase tracking-wide text-slate-500">{caption}</Text>
                        {(groupList.items ?? []).slice(0, shown).map((group) => (
                            <GroupRow key={group.id} group={group} />
                        ))}
                        {shown < total && (
                            <Pressable
                                onPress={showMore}
                                disabled={groupList.loadingMore}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: groupList.loadingMore, busy: groupList.loadingMore }}
                                className="h-[46px] flex-row items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white active:bg-slate-50"
                            >
                                {groupList.loadingMore && <ActivityIndicator size="small" color={NAVY} />}
                                <Text className="font-sans-bold text-sm text-slate-700">
                                    {groupList.loadingMore
                                        ? 'Loading…'
                                        : `Show more (${Math.min(shown, rowCount).toLocaleString('en-PH')} of ${total.toLocaleString('en-PH')})`}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </ScrollView>

            {/* Record a Group, always at hand. */}
            <View className="border-t border-slate-200 bg-white px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
                <Pressable
                    onPress={() => router.push('/record-free-uniform-group')}
                    accessibilityRole="button"
                    className="h-[50px] flex-row items-center justify-center gap-2 rounded-xl active:opacity-90"
                    style={{ backgroundColor: NAVY }}
                >
                    <Plus size={18} color="#ffffff" />
                    <Text className="font-sans-bold text-[15.5px] text-white">Record a Group</Text>
                </Pressable>
            </View>
        </View>
    );
}

/** One group: its number and enrollment date, two names (+ the rest), the sets; All Given in green or N Pending in amber. */
function GroupRow({ group }: { group: FreeUniformGroupRow }) {
    const names = group.names.join(', ') + (group.more_names > 0 ? ` +${group.more_names}` : '');
    const pending = group.still_to_give > 0;
    const tag = pending ? `${group.still_to_give.toLocaleString('en-PH')} Pending` : 'All Given';

    return (
        <Pressable
            onPress={() => router.push({ pathname: '/free-uniform-group/[id]', params: { id: String(group.id) } })}
            accessibilityRole="button"
            accessibilityLabel={`Group ${group.id}, ${formatDate(group.enrolled_on)}, ${names}, ${group.sets}, ${tag}. Open.`}
            className="flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
        >
            <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="font-sans-bold text-[15px] text-slate-900">
                    Group #{group.id} · {formatDate(group.enrolled_on)}
                </Text>
                <Text numberOfLines={1} className="mt-0.5 font-sans text-[13.5px] text-slate-600">
                    {names}
                </Text>
                <Text numberOfLines={1} className="mt-0.5 font-sans-bold text-[12.5px] text-slate-500">
                    {group.sets}
                </Text>
            </View>
            <Text
                className="rounded-full px-2.5 py-1 font-sans-bold text-[11.5px]"
                style={{ color: pending ? AMBER : GREEN, backgroundColor: pending ? '#fef3c7' : '#d1fae5' }}
            >
                {tag}
            </Text>
            <ChevronRight size={18} color="#94a3b8" />
        </Pressable>
    );
}

/** Nothing to list: a soft circle, the title and one line. */
function Empty({ icon: Icon, title, line }: { icon: LucideIcon; title: string; line: string }) {
    return (
        <View className="items-center px-6 pt-14">
            <View className="h-[72px] w-[72px] items-center justify-center rounded-full bg-slate-200">
                <Icon size={32} color="#64748b" strokeWidth={2.2} />
            </View>
            <Text className="mt-3.5 text-center font-sans-bold text-lg text-slate-900">{title}</Text>
            <Text className="mt-1.5 text-center font-sans text-sm leading-5 text-slate-500">{line}</Text>
        </View>
    );
}
