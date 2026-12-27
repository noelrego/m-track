import { useRef, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { SymbolIcon } from '../../shared/components/Visuals';
import { categoryColors } from '../reports/category-colors';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Delete,
  Pencil,
  BookOpen,
  Tags,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { ExpenseCategoryKey } from '../../common';
import { apiFetch, getApiErrorMessage, readApiBody } from '../../shared/api/api-client';
import { Modal } from '../../shared/components/Modal';
import { normalizeInrInput, parseInrToPaise } from '../../shared/utils/money';
import { EmiScheduleFields } from '../emis/EmiScheduleFields';
import type { EmiAmountMode, EmiScheduleFormValue } from '../emis/emi.types';
import type { CategoryOption, TagOption } from './home.types';
import type { ExpenseItem } from '../expenses/expenses.types';
import type { JournalOption } from '../spending-journals/journal.types';
import { JournalSelector } from '../spending-journals/JournalSelector';

interface AddExpenseModalProps {
  journal?: JournalOption;
  expense?: ExpenseItem | null;
  initialCategoryKey?: ExpenseCategoryKey;
  initialDate?: string;
  isOpen: boolean;
  onClose: () => void;
  onCreated: (saved?: ExpenseItem) => void;
}

const categoryOrder = [
  ExpenseCategoryKey.Needs,
  ExpenseCategoryKey.Wants,
  ExpenseCategoryKey.Rent,
  ExpenseCategoryKey.Emis,
  ExpenseCategoryKey.Extra,
  ExpenseCategoryKey.Invest,
];

function getTodayDateInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function normalizeCategoryOrder(categories: CategoryOption[]) {
  return [...categories].sort(
    (first, second) =>
      categoryOrder.indexOf(first.normalizedName) - categoryOrder.indexOf(second.normalizedName),
  );
}

export function AddExpenseModal({
  journal,
  expense,
  initialCategoryKey,
  initialDate,
  isOpen,
  onClose,
  onCreated,
}: AddExpenseModalProps) {
  const [picker, setPicker] = useState<'tags' | 'journal' | 'note'>();
  const [journalName, setJournalName] = useState('');
  const [keypad, setKeypad] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState('');
  const [journalId, setJournalId] = useState('');
  const [date, setDate] = useState(getTodayDateInputValue);
  const [emiName, setEmiName] = useState('');
  const [emiLender, setEmiLender] = useState('');
  const [emiAmountMode, setEmiAmountMode] = useState<EmiAmountMode>('monthly');
  const [emiNumberOfMonths, setEmiNumberOfMonths] = useState('12');
  const [note, setNote] = useState('');
  const [tagSearch, setTagSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [tags, setTags] = useState<TagOption[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreatingTag, setIsCreatingTag] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setPicker(undefined);
    setKeypad(!expense);
    setJournalName(journal?.name ?? expense?.journalName ?? '');
    setCategories([]);
    setDate(expense?.date ?? initialDate ?? getTodayDateInputValue());
    setAmount(expense ? (expense.amountPaise / 100).toFixed(2) : '');
    setNote(expense?.note ?? '');
    setSelectedCategoryId(expense?.category.id ?? '');
    setSelectedTagIds(expense?.tags.map((tag) => tag.id) ?? []);
    setJournalId(journal?.id ?? expense?.journalId ?? '');
    setError('');

    const controller = new AbortController();

    loadOptions(controller.signal);

    return () => {
      controller.abort();
    };
  }, [initialCategoryKey, initialDate, isOpen, journal?.id, expense]);

  const selectedCategory = categories.find((category) => category.id === selectedCategoryId);
  const isEmi =
    !expense && !journal && selectedCategory?.normalizedName === ExpenseCategoryKey.Emis;

  const selectedTags = useMemo(
    () => tags.filter((tag) => selectedTagIds.includes(tag.id)),
    [selectedTagIds, tags],
  );

  const visibleTags = useMemo(() => {
    const search = tagSearch.trim().toLowerCase();

    return tags
      .filter((tag) => !selectedTagIds.includes(tag.id))
      .filter((tag) => (search ? tag.name.toLowerCase().includes(search) : true))
      .slice(0, 8);
  }, [selectedTagIds, tagSearch, tags]);
  const canCreateTag = useMemo(() => {
    const search = tagSearch.trim().toLowerCase();

    return Boolean(search) && !tags.some((tag) => tag.name.toLowerCase() === search);
  }, [tagSearch, tags]);

  async function loadOptions(signal?: AbortSignal) {
    setIsLoadingOptions(true);
    setError('');

    try {
      const [categoriesResponse, tagsResponse] = await Promise.all([
        apiFetch('/categories', { signal }),
        apiFetch('/tags', { signal }),
      ]);
      const [categoriesData, tagsData] = await Promise.all([
        readApiBody(categoriesResponse),
        readApiBody(tagsResponse),
      ]);

      if (!categoriesResponse.ok) {
        setError(getApiErrorMessage(categoriesData, 'Unable to load categories.'));
        return;
      }

      if (!tagsResponse.ok) {
        setError(getApiErrorMessage(tagsData, 'Unable to load tags.'));
        return;
      }

      if (signal?.aborted) {
        return;
      }

      const categoryOptions = normalizeCategoryOrder(
        (Array.isArray(categoriesData) ? categoriesData : []).filter(
          (category: CategoryOption) =>
            !(journal || expense) || category.normalizedName !== ExpenseCategoryKey.Emis,
        ),
      );
      if (expense && !categoryOptions.some((category) => category.id === expense.category.id)) {
        categoryOptions.push({
          ...expense.category,
          normalizedName: expense.category.normalizedName ?? ExpenseCategoryKey.Needs,
        });
      }

      setCategories(categoryOptions);
      setTags(Array.isArray(tagsData) ? tagsData : []);
      setSelectedCategoryId(
        (currentCategoryId) =>
          currentCategoryId ||
          categoryOptions.find((category) => category.normalizedName === initialCategoryKey)?.id ||
          categoryOptions[0]?.id ||
          '',
      );
    } catch {
      if (!signal?.aborted) {
        setError('Unable to reach the API. Please try again.');
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoadingOptions(false);
      }
    }
  }

  function resetForm() {
    setAmount('');
    setDate(getTodayDateInputValue());
    setEmiName('');
    setEmiLender('');
    setEmiAmountMode('monthly');
    setEmiNumberOfMonths('12');
    setNote('');
    setTagSearch('');
    setSelectedTagIds([]);
    setSelectedCategoryId('');
    setError('');
  }

  function closeModal() {
    if (isSaving || isCreatingTag) {
      return;
    }

    resetForm();
    onClose();
  }

  function toggleTag(tagId: string) {
    setSelectedTagIds((currentIds) =>
      currentIds.includes(tagId)
        ? currentIds.filter((currentId) => currentId !== tagId)
        : [...currentIds, tagId],
    );
  }

  function updateEmiField(field: keyof EmiScheduleFormValue, value: string) {
    switch (field) {
      case 'amount':
        setError('');
        setAmount(value);
        break;
      case 'amountMode':
        setEmiAmountMode(value as EmiAmountMode);
        break;
      case 'lender':
        setEmiLender(value);
        break;
      case 'name':
        setEmiName(value);
        break;
      case 'numberOfMonths':
        setEmiNumberOfMonths(value);
        break;
      case 'startDate':
        setDate(value);
        break;
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || isCreatingTag || isLoadingOptions) return;
    setError('');

    const amountPaise = parseInrToPaise(amount);

    if (!amountPaise) {
      setError('Enter a valid amount like 200 or 200.96.');
      return;
    }

    if (!selectedCategoryId) {
      setError('Select a category.');
      return;
    }

    const numberOfMonths = Number(emiNumberOfMonths);

    if (isEmi && !emiName.trim()) {
      setError('Enter a name for this EMI, such as House loan.');
      return;
    }

    if (
      isEmi &&
      (!Number.isInteger(numberOfMonths) || numberOfMonths < 1 || numberOfMonths > 600)
    ) {
      setError('Enter a valid number of months between 1 and 600.');
      return;
    }

    setIsSaving(true);

    try {
      const expensePath = journal ? `/spending-journals/${journal.id}/expenses` : '/expenses';
      const response = await apiFetch(
        isEmi ? '/emis' : expense ? `${expensePath}/${expense.id}` : expensePath,
        {
          method: expense ? 'PATCH' : 'POST',
          body: JSON.stringify(
            isEmi
              ? {
                  name: emiName.trim(),
                  lender: emiLender.trim() || undefined,
                  amountMode: emiAmountMode,
                  amountPaise,
                  numberOfMonths,
                  startDate: date,
                  categoryId: selectedCategoryId,
                  tagIds: selectedTagIds,
                  note: note.trim() || undefined,
                }
              : {
                  amountPaise,
                  date,
                  ...(expense?.category.id === selectedCategoryId
                    ? {}
                    : { categoryId: selectedCategoryId }),
                  tagIds: selectedTagIds,
                  note: note.trim(),
                  journalId: journalId || null,
                },
          ),
        },
      );
      const data = await readApiBody(response);

      if (!response.ok) {
        setError(
          getApiErrorMessage(
            data,
            isEmi ? 'Unable to create EMI plan.' : 'Unable to save expense.',
          ),
        );
        return;
      }

      resetForm();
      onCreated(isEmi ? undefined : (data as ExpenseItem));
      onClose();
    } catch {
      setError('Unable to reach the API. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCreateTag() {
    const name = tagSearch.trim();

    if (!name || isCreatingTag) {
      return;
    }

    setIsCreatingTag(true);
    setError('');

    try {
      const response = await apiFetch('/tags', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      const data = await readApiBody(response);

      if (!response.ok) {
        setError(getApiErrorMessage(data, 'Unable to create tag.'));
        return;
      }

      const createdTag = data as TagOption;

      setTags((currentTags) => [createdTag, ...currentTags]);
      setSelectedTagIds((currentIds) => [...currentIds, createdTag.id]);
      setTagSearch('');
    } catch {
      setError('Unable to reach the API. Please try again.');
    } finally {
      setIsCreatingTag(false);
    }
  }

  function padKey(key: string) {
    const field = input.current;
    const start = field?.selectionStart ?? amount.length;
    const end = field?.selectionEnd ?? amount.length;
    const from = key === 'delete' && start === end ? Math.max(0, start - 1) : start;
    const insert = key === 'delete' ? '' : key === '.' && from === 0 ? '0.' : key;
    const next = amount.slice(0, from) + insert + amount.slice(end);
    if (!/^\d{0,13}(\.\d{0,2})?$/.test(next)) return;
    setAmount(next);
    setError('');
    field?.focus({ preventScroll: true });
    requestAnimationFrame(() =>
      field?.setSelectionRange(from + insert.length, from + insert.length),
    );
  }
  function choose(field: 'note' | 'journal' | 'tags') {
    setPicker(field);
  }
  function finishPicker() {
    setKeypad(false);
    setPicker(undefined);
  }
  const busy = isSaving || isCreatingTag;
  const dateControl = !isEmi && (
    <label className="entry-day glass">
      <CalendarDays size={16} />
      {!date
        ? 'Date'
        : date === getTodayDateInputValue()
          ? 'Today'
          : new Date(date + 'T00:00:00').toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: '2-digit',
            })}
      <ChevronDown size={15} />
      <input
        form="expense-form"
        aria-label="Date"
        required
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
    </label>
  );
  const title = expense ? 'Edit expense' : isEmi ? 'Add EMI plan' : 'Add expense';
  const tagLabel = selectedTags.map((tag) => tag.name).join(', ');
  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={closeModal}
        title={title}
        action={dateControl}
        className="entry"
      >
        <form className="entry-form" id="expense-form" onSubmit={handleSubmit}>
          {!isEmi && (
            <label className="amount-entry" onClick={() => setKeypad(true)}>
              ₹
              <input
                ref={input}
                aria-label="Amount in rupees"
                placeholder="0"
                type="text"
                inputMode="none"
                autoFocus={!expense}
                autoComplete="off"
                value={amount}
                onFocus={() => setKeypad(true)}
                style={{
                  width: Math.max(amount.length, 1) + 'ch',
                  fontSize:
                    amount.length > 8
                      ? 'clamp(22px,6vw,29px)'
                      : amount.length > 5
                        ? '0.73em'
                        : undefined,
                }}
                onChange={(e) => {
                  setAmount(normalizeInrInput(e.target.value).replace(/^\./, '0.'));
                  setError('');
                }}
              />
            </label>
          )}
          <div role="group" aria-label="Category" className="category-picks">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={selectedCategoryId === c.id}
                style={{ '--active': categoryColors[c.normalizedName] } as React.CSSProperties}
                onClick={() => {
                  setSelectedCategoryId(c.id);
                  setError('');
                }}
              >
                <span className="relative">
                  <SymbolIcon kind={c.normalizedName} />
                  {selectedCategoryId === c.id && (
                    <i>
                      <Check />
                    </i>
                  )}
                </span>
                {c.name}
              </button>
            ))}
            {isLoadingOptions && <span className="muted">Loading categories…</span>}
          </div>
          {isEmi && (
            <EmiScheduleFields
              disabled={busy}
              onChange={updateEmiField}
              value={{
                amount,
                amountMode: emiAmountMode,
                lender: emiLender,
                name: emiName,
                numberOfMonths: emiNumberOfMonths,
                startDate: date,
              }}
            />
          )}
          {keypad && !isEmi ? (
            <>
              <button
                type="button"
                className="entry-note"
                aria-label={note ? `Note, ${note}` : 'Add a note'}
                onClick={() => choose('note')}
              >
                <Pencil size={18} />
                <span className="truncate">{note || 'Add a note'}</span>
              </button>
              <div className="extra-fields">
                <button
                  type="button"
                  aria-label={tagLabel ? `Tags, ${tagLabel}` : 'Tags'}
                  onClick={() => choose('tags')}
                >
                  <Tags size={19} />
                  <span className="truncate">{tagLabel || 'Tags'}</span>
                  <Plus size={18} />
                </button>
                {!journal && (
                  <button
                    type="button"
                    aria-label={journalName ? `Journal, ${journalName}` : 'Journal'}
                    onClick={() => choose('journal')}
                  >
                    <BookOpen size={19} />
                    <span className="truncate">{journalName || 'Journal'}</span>
                    <Plus size={18} />
                  </button>
                )}
              </div>
            </>
          ) : (
            <div>
              <button type="button" className="line-row" onClick={() => choose('note')}>
                <span className="symbol" data-tone="wants">
                  <Pencil />
                </span>
                <b>Note</b>
                <span className="value truncate">{note || 'Add a note'}</span>
                <ChevronRight size={17} />
              </button>
              <button type="button" className="line-row" onClick={() => choose('tags')}>
                <span className="symbol" data-tone="emis">
                  <Tags />
                </span>
                <b>Tags</b>
                <span className="value truncate">
                  {tagLabel ? <span className="picked-tag">{tagLabel}</span> : 'None'}
                </span>
                <ChevronRight size={17} />
              </button>
              {!isEmi && !journal && (
                <button type="button" className="line-row" onClick={() => choose('journal')}>
                  <span className="symbol" data-tone="journals">
                    <BookOpen />
                  </span>
                  <b>Journal</b>
                  <span className="value picked-journal">
                    {journalName && <SymbolIcon kind="journals" text={journalName} />}
                    <span className="truncate">{journalName || 'No journal'}</span>
                  </span>
                  <ChevronRight size={17} />
                </button>
              )}
            </div>
          )}
          {journal && <small className="truncate">Journal · {journal.name}</small>}
          {keypad && !isEmi && (
            <div className="keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'delete'].map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-label={key === 'delete' ? 'Backspace' : key}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => padKey(key)}
                >
                  {key === 'delete' ? <Delete /> : key}
                </button>
              ))}
            </div>
          )}
          {error && (
            <p className="danger" role="alert">
              {error}
            </p>
          )}
          <button
            className="primary-btn entry-save"
            disabled={busy || isLoadingOptions}
            type="submit"
          >
            {isSaving
              ? 'Saving…'
              : expense
                ? 'Save changes'
                : isEmi
                  ? 'Create EMI'
                  : 'Save expense'}
          </button>
        </form>
      </Modal>
      {picker === 'journal' && (
        <JournalSelector
          value={journalId}
          onClose={() => setPicker(undefined)}
          onChange={(item) => {
            setJournalId(item?.id ?? '');
            setJournalName(item?.name ?? '');
            finishPicker();
          }}
        />
      )}
      <Modal
        title="Note"
        isOpen={picker === 'note'}
        onClose={() => setPicker(undefined)}
        footer={
          <button className="primary-btn w-full" onClick={finishPicker}>
            Done
          </button>
        }
      >
        <textarea
          autoFocus
          className="border w-full p-4"
          aria-label="Note"
          placeholder="Add a note"
          maxLength={500}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Modal>
      <Modal
        title="Tags"
        isOpen={picker === 'tags'}
        onClose={() => {
          if (!busy) setPicker(undefined);
        }}
        footer={
          <button className="primary-btn w-full" disabled={busy} onClick={finishPicker}>
            Done
          </button>
        }
      >
        <label className="search-box">
          <Search size={19} />
          <input
            aria-label="Search tags"
            value={tagSearch}
            onChange={(e) => setTagSearch(e.target.value)}
            placeholder="Search tags"
          />
        </label>
        <div className="tag-choices">
          {[...selectedTags, ...visibleTags].map((tag) => (
            <button
              key={tag.id}
              onClick={() => toggleTag(tag.id)}
              aria-pressed={selectedTagIds.includes(tag.id)}
            >
              {tag.name} {selectedTagIds.includes(tag.id) && <X size={16} />}
            </button>
          ))}
          {canCreateTag && (
            <button disabled={busy} onClick={handleCreateTag}>
              <Plus size={16} /> Create “{tagSearch.trim()}”
            </button>
          )}
        </div>
        {error && (
          <p className="danger" role="alert">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}
