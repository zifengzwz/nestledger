<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { api, type LedgerRecord, type RecordPage } from "../api";
import { money, recordDate } from "../utils";
import Modal from "./Modal.vue";

const props = defineProps<{
  category: string;
  subcategory?: string;
  amountCents: number;
  count: number;
  from: string;
  to: string;
  books: { id: string; name: string }[];
  allBooks: boolean;
  userId: string;
  createdBy: string;
}>();
const emit = defineEmits<{ close: [] }>();
const requestSize = 100;
const displaySize = 20;
const visibleCount = ref(displaySize);
const records = ref<LedgerRecord[]>([]);
const bookNames = new Map(props.books.map(({ id, name }) => [id, name]));
const visibleRecords = computed(() => records.value.slice(0, visibleCount.value));
const loading = ref(true);
const error = ref("");
let closed = false;
onBeforeUnmount(() => { closed = true; });

async function loadBook(bookId: string) {
  const params = new URLSearchParams({
    from: props.from,
    to: props.to,
    type: "expense",
    category: props.category,
    pageSize: String(requestSize),
  });
  if (props.subcategory) params.set("subcategory", props.subcategory);
  if (props.createdBy) params.set("createdBy", props.createdBy);
  const entries: LedgerRecord[] = [];
  for (let page = 1; !closed; page++) {
    params.set("page", String(page));
    const result = await api<RecordPage>(`/books/${encodeURIComponent(bookId)}/records?${params}`);
    entries.push(...result.items);
    if (page * result.pageSize >= result.total || !result.items.length) break;
  }
  return entries;
}

async function load() {
  loading.value = true;
  error.value = "";
  const entries: LedgerRecord[] = [];
  try {
    // The existing endpoint orders by date. Load all matching pages before
    // displaying the amount order, including when it spans multiple books.
    for (let start = 0; !closed && start < props.books.length; start += 4) {
      const batch = await Promise.allSettled(
        props.books.slice(start, start + 4).map(({ id }) => loadBook(id)),
      );
      for (const result of batch) {
        if (result.status === "rejected") throw result.reason;
        entries.push(...result.value);
      }
    }
    if (closed) return;
    records.value = entries.sort((a, b) =>
      b.amountCents - a.amountCents ||
      b.occurredAt.localeCompare(a.occurredAt) ||
      a.id.localeCompare(b.id),
    );
    visibleCount.value = displaySize;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "无法加载支出明细，请重试";
  } finally {
    loading.value = false;
  }
}
onMounted(load);
</script>

<template>
  <Modal
    :title="`${category}${subcategory ? ' · ' + subcategory : ''}支出明细`"
    @close="emit('close')"
  >
    <p class="detail-summary">本期共 {{ count }} 笔 · 合计 <strong>¥{{ money(amountCents) }}</strong></p>
    <p v-if="loading" class="tiny muted" role="status">正在加载支出明细…</p>
    <template v-else-if="error">
      <p class="form-error" role="alert">{{ error }}</p>
      <button type="button" class="text-button detail-more" @click="load">重新加载</button>
    </template>
    <p v-else-if="!records.length" class="tiny muted">本期没有符合条件的记录。</p>
    <template v-else>
      <ul class="expense-detail-list">
        <li v-for="record in visibleRecords" :key="record.id">
          <div>
            <strong>{{ record.subcategory || record.category }}</strong>
            <p v-if="record.note" class="expense-detail-note">{{ record.note }}</p>
            <p class="tiny muted">
              {{ recordDate(record.occurredAt) }} · {{ record.paymentSource }}<template
                v-if="record.createdBy === userId || record.createdByName"
              > · {{ record.createdBy === userId ? '我' : record.createdByName }}</template>
              <template v-if="allBooks && bookNames.has(record.bookId)"> · {{ bookNames.get(record.bookId) }}</template>
            </p>
          </div>
          <strong class="expense-detail-amount">¥{{ money(record.amountCents) }}</strong>
        </li>
      </ul>
      <button
        v-if="visibleCount < records.length"
        type="button"
        class="text-button detail-more"
        @click="visibleCount += displaySize"
      >显示更多（{{ visibleRecords.length }}/{{ records.length }}）</button>
    </template>
  </Modal>
</template>

<style scoped>
.detail-summary { margin-bottom: 12px; color: var(--text); font-size: 13px; }
.expense-detail-list { margin: 0; padding: 0; list-style: none; }
.expense-detail-list li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
  overflow-wrap: anywhere;
}
.expense-detail-note { margin: 2px 0; }
.expense-detail-amount { white-space: nowrap; font-variant-numeric: tabular-nums; }
.detail-more { margin-top: 8px; }
</style>
