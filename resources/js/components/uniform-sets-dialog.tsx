import { useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    LoaderCircle,
    Pencil,
    Plus,
    Save,
    Shirt,
    X,
} from 'lucide-react';
import { useState } from 'react';
import UniformSetController from '@/actions/App/Http/Controllers/UniformSetController';
import DraftRestoredNotice from '@/components/draft-restored-notice';
import { LINE_BUTTON, SOLID_BUTTON } from '@/components/new-look';
import { Field, InputBox, SelectBox } from '@/components/product-form-parts';
import {
    WINDOW_HEAD,
    WINDOW_ROW,
    WindowTable,
} from '@/components/report-parts';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useFormDraft } from '@/hooks/use-form-draft';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { confirmLeave } from '@/lib/back-guard';
import { cn } from '@/lib/utils';
import type { UniformSetOption } from '@/types';

type SetForm = {
    name: string;
    blouse_product_id: string;
    polo_product_id: string;
    pants_product_id: string;
    ladies_pants_product_id: string;
    skirt_product_id: string;
    sold_as_set: boolean;
};

const BUTTON = 'h-9.5 px-4 text-sm';

/**
 * The uniform sets, one per course (the new look, 13 Dec 2026, from the
 * approved pictures): what its free set is made of (the blouse and / or
 * polo, and the pants), each an existing product with its own Item Code and
 * sizes. Sold as a set, students can also buy it whole in the store, at
 * what its pieces cost (girls choose the ladies' pants or the skirt). Add a
 * set, or change one.
 */
export default function UniformSetsDialog({
    open,
    sets,
    products,
    onClose,
}: {
    open: boolean;
    sets: UniformSetOption[];
    products: { id: number; name: string }[];
    onClose: () => void;
}) {
    // null: the list; 'new': adding a set; a set: changing it.
    const [editing, setEditing] = useState<UniformSetOption | 'new' | null>(
        null,
    );

    const close = () => {
        setEditing(null);
        onClose();
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(isOpen) => !isOpen && confirmLeave(close)}
        >
            <DialogContent
                className={cn(
                    'flex max-h-[94vh] flex-col gap-0 overflow-hidden rounded-[22px] border-slate-200 p-0 [&>button:last-child]:hidden',
                    editing === null ? 'sm:max-w-250' : 'sm:max-w-160',
                )}
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4.5">
                    <div className="flex items-start gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                            <Shirt size={21} />
                        </span>
                        <div>
                            <DialogTitle className="text-lg font-semibold">
                                {editing === null
                                    ? 'Uniform Sets'
                                    : editing === 'new'
                                      ? 'Add a Set'
                                      : `Change the ${editing.name} Set`}
                            </DialogTitle>
                            <DialogDescription className="text-sm text-slate-500">
                                {editing === null
                                    ? "One set per course: a polo and pants (male), or a blouse and ladies' pants or a skirt (female)."
                                    : 'One set per course.'}
                            </DialogDescription>
                        </div>
                    </div>
                    <DialogClose className="flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                        <X size={20} />
                        <span className="sr-only">Close</span>
                    </DialogClose>
                </div>

                {editing !== null ? (
                    <SetEditor
                        key={editing === 'new' ? 'new' : editing.id}
                        set={editing === 'new' ? null : editing}
                        products={products}
                        onDone={() => setEditing(null)}
                    />
                ) : (
                    <>
                        <div className="min-h-0 overflow-y-auto">
                            {sets.length === 0 ? (
                                <p className="px-6 py-12 text-center text-sm text-slate-500">
                                    No uniform set yet. Add one for each course,
                                    e.g. BSIT.
                                </p>
                            ) : (
                                <WindowTable minWidth="min-w-190">
                                    <thead>
                                        <tr className={WINDOW_HEAD}>
                                            <th>Set</th>
                                            <th>Top</th>
                                            <th>Pants</th>
                                            <th className="text-right">
                                                Given To
                                            </th>
                                            <th>
                                                <span className="sr-only">
                                                    Change
                                                </span>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sets.map((set) => (
                                            <tr
                                                key={set.id}
                                                data-test="uniform-set-row"
                                                className={cn(
                                                    WINDOW_ROW,
                                                    'align-middle',
                                                )}
                                            >
                                                <td>
                                                    <span className="block font-semibold">
                                                        {set.name} set
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            'block text-[13px]',
                                                            set.sold_as_set
                                                                ? 'text-blue-700'
                                                                : 'text-slate-500',
                                                        )}
                                                    >
                                                        {set.sold_as_set
                                                            ? 'Sold as a set in the store'
                                                            : 'Not sold as a set in the store'}
                                                    </span>
                                                </td>
                                                <td>
                                                    {[
                                                        set.blouse
                                                            ?.product_name,
                                                        set.polo?.product_name,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' or ') || '—'}
                                                </td>
                                                <td>
                                                    <span className="block">
                                                        {set.pants
                                                            ?.product_name ??
                                                            '—'}
                                                    </span>
                                                    {(set.ladies_pants ||
                                                        set.skirt) && (
                                                        <span className="block text-[13px] text-slate-500">
                                                            Girls:{' '}
                                                            {[
                                                                set.ladies_pants
                                                                    ?.product_name,
                                                                set.skirt
                                                                    ?.product_name,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(' or ')}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="text-right whitespace-nowrap">
                                                    {set.students_count}{' '}
                                                    {set.students_count === 1
                                                        ? 'student'
                                                        : 'students'}
                                                </td>
                                                <td className="text-right">
                                                    <button
                                                        type="button"
                                                        data-test="change-set"
                                                        onClick={() =>
                                                            setEditing(set)
                                                        }
                                                        className={cn(
                                                            LINE_BUTTON,
                                                            'h-8 px-3 text-[13px]',
                                                        )}
                                                    >
                                                        <Pencil size={14} />
                                                        Change
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </WindowTable>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 py-3.5">
                            <button
                                type="button"
                                data-test="add-set"
                                onClick={() => setEditing('new')}
                                className={cn(SOLID_BUTTON, BUTTON)}
                            >
                                <Plus size={16} />
                                Add a Set
                            </button>
                            <DialogClose className={cn(LINE_BUTTON, BUTTON)}>
                                Close
                            </DialogClose>
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

/**
 * Add a set, or change one: its course name, its products, and whether
 * students can buy the whole set in the store.
 */
function SetEditor({
    set,
    products,
    onDone,
}: {
    set: UniformSetOption | null;
    products: { id: number; name: string }[];
    onDone: () => void;
}) {
    const form = useForm<SetForm>({
        name: set?.name ?? '',
        blouse_product_id: set?.blouse ? String(set.blouse.product_id) : '',
        polo_product_id: set?.polo ? String(set.polo.product_id) : '',
        pants_product_id: set?.pants ? String(set.pants.product_id) : '',
        ladies_pants_product_id: set?.ladies_pants
            ? String(set.ladies_pants.product_id)
            : '',
        skirt_product_id: set?.skirt ? String(set.skirt.product_id) : '',
        sold_as_set: set?.sold_as_set ?? false,
    });
    const { data, setData, errors, processing } = form;

    // What was typed is kept until saved, and leaving asks first.
    const draft = useFormDraft(
        `uniform-set-${set?.id ?? 'new'}`,
        data,
        (saved) => setData(saved),
    );
    const unsaved = useUnsavedChanges(form.isDirty && !processing, {
        discardDraft: draft.discard,
    });

    const productSelect = (
        field: keyof Omit<SetForm, 'name' | 'sold_as_set'>,
        label: string,
        hint: string,
        required = false,
    ) => (
        <Field
            id={`uniform-set-${field}`}
            label={label}
            error={errors[field]}
            required={required && data[field] === ''}
        >
            <SelectBox
                id={`uniform-set-${field}`}
                value={data[field]}
                chosen={data[field] !== ''}
                invalid={Boolean(errors[field])}
                onChange={(event) => setData(field, event.target.value)}
            >
                <option value="">{hint}</option>
                {products.map((product) => (
                    <option key={product.id} value={product.id}>
                        {product.name}
                    </option>
                ))}
            </SelectBox>
        </Field>
    );

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                const options = {
                    preserveScroll: true,
                    onSuccess: (page: { component: string }) => {
                        draft.clear(page);
                        onDone();
                    },
                };

                if (set) {
                    form.put(UniformSetController.update(set.id).url, options);
                } else {
                    form.post(UniformSetController.store().url, options);
                }
            }}
            className="flex min-h-0 flex-col"
        >
            {unsaved.prompt}
            <div className="min-h-0 space-y-3.5 overflow-y-auto px-6 py-4">
                {draft.restored && (
                    <DraftRestoredNotice
                        newLook
                        onDiscard={draft.discard}
                        onDismiss={draft.dismiss}
                    />
                )}

                <Field
                    id="uniform-set-name"
                    label="Course"
                    error={errors.name}
                    required={data.name.trim() === ''}
                >
                    <InputBox
                        id="uniform-set-name"
                        value={data.name}
                        onChange={(event) =>
                            setData('name', event.target.value)
                        }
                        maxLength={60}
                        placeholder="e.g. BSIT"
                        invalid={Boolean(errors.name)}
                        autoFocus
                    />
                </Field>

                <div className="grid gap-3.5 sm:grid-cols-2">
                    {productSelect(
                        'polo_product_id',
                        'Polo (for male students)',
                        'No polo',
                    )}
                    {productSelect(
                        'blouse_product_id',
                        'Blouse (for female students)',
                        'No blouse',
                    )}
                </div>
                {productSelect(
                    'pants_product_id',
                    'Pants',
                    'Choose the pants…',
                    true,
                )}

                <div className="space-y-3 rounded-[14px] border border-slate-200 p-3.5">
                    <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                            type="checkbox"
                            data-test="sold-as-set"
                            checked={data.sold_as_set}
                            onChange={(event) =>
                                setData('sold_as_set', event.target.checked)
                            }
                            aria-invalid={Boolean(errors.sold_as_set)}
                            className="mt-0.5 size-4.5 shrink-0 accent-slate-900"
                        />
                        <span>
                            <span className="block text-sm font-medium">
                                Sell this set in the store
                            </span>
                            <span className="block text-[13px] leading-5 text-slate-500">
                                Students can buy the top and bottom together, at
                                what the two cost. Boys get the polo and pants;
                                girls get the blouse and the ladies&apos; pants
                                or the skirt.
                            </span>
                        </span>
                    </label>
                    {errors.sold_as_set && (
                        <p className="text-[13px] text-red-700">
                            {errors.sold_as_set}
                        </p>
                    )}
                    <div className="grid gap-3.5 sm:grid-cols-2">
                        {productSelect(
                            'ladies_pants_product_id',
                            "Ladies' Pants (for girls)",
                            "No ladies' pants",
                        )}
                        {productSelect(
                            'skirt_product_id',
                            'Skirt (for girls)',
                            'No skirt',
                        )}
                    </div>
                </div>

                <p className="text-[13px] leading-5 text-slate-500">
                    Each is a product in Products, with its own Item Code and
                    sizes. A product not there yet? Add it in Products first.
                    {set &&
                        ' Students already given this set keep the pieces they got.'}
                </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-3.5">
                {/* Going back throws what was typed away (asks first). */}
                <button
                    type="button"
                    data-test="back-to-sets"
                    onClick={() =>
                        unsaved.confirmDiscard(() => {
                            draft.discard();
                            onDone();
                        })
                    }
                    className={cn(LINE_BUTTON, BUTTON)}
                >
                    <ArrowLeft size={16} />
                    Back to Sets
                </button>
                <button
                    type="submit"
                    data-test="save-set"
                    disabled={processing}
                    className={cn(
                        SOLID_BUTTON,
                        BUTTON,
                        'disabled:pointer-events-none disabled:opacity-40',
                    )}
                >
                    {processing ? (
                        <LoaderCircle size={16} className="animate-spin" />
                    ) : (
                        <Save size={16} />
                    )}
                    Save Set
                </button>
            </div>
        </form>
    );
}
