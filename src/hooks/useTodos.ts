import { confirm } from '@tauri-apps/plugin-dialog';
import { useState, useEffect, useCallback } from 'react';
import { getTodos, createTodo, toggleTodo, updateTodo, deleteTodo } from '../lib/db';
import type { Todo } from '../lib/types';

export function useTodos(onPetUpdated?: () => void) {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [input, setInput] = useState('');

  const reload = useCallback(async () => {
    const list = await getTodos();
    setTodos(list);
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const handleAdd = useCallback(async () => {
    if (!input.trim()) return;
    await createTodo(input.trim(), 'normal');
    setInput('');
    await reload();
  }, [input, reload]);

  const handleToggle = useCallback(async (id: number, currentDone: number) => {
    const goingDone = currentDone === 0;
    await toggleTodo(id, goingDone);
    if (goingDone) onPetUpdated?.();
    await reload();
  }, [reload, onPetUpdated]);

  const handleSetPriority = useCallback(async (id: number, priority: 'normal' | 'high') => {
    await updateTodo(id, priority);
    await reload();
  }, [reload]);

  const handleDelete = useCallback(async (id: number) => {
    const ok = await confirm('確定要刪除此任務？', { title: '刪除任務', kind: 'warning' });
    if (!ok) return;
    await deleteTodo(id);
    await reload();
  }, [reload]);

  return { todos, input, setInput, handleAdd, handleToggle, handleSetPriority, handleDelete };
}
