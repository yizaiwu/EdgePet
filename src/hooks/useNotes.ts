import { confirm } from '@tauri-apps/plugin-dialog';
import { useState, useCallback } from 'react';
import { getNotes, createNote, saveNote, deleteNote } from '../lib/db';
import type { NoteSummary, NoteDetail } from '../lib/types';

export function useNotes() {
  const [notes, setNotes]               = useState<NoteSummary[]>([]);
  const [selectedNote, setSelectedNote] = useState<NoteDetail | null>(null);
  const [noteSaving, setNoteSaving]     = useState(false);

  const loadNotes = useCallback(async () => {
    const list = await getNotes();
    setNotes(list);
  }, []);

  const selectNote = useCallback((note: NoteDetail | null) => {
    setSelectedNote(note);
  }, []);

  const addNote = useCallback(async (title: string): Promise<NoteDetail | null> => {
    const exists = notes.some(n => n.title === title);
    if (exists) return null;
    try {
      const created = await createNote(title, '');
      await loadNotes();
      return created;
    } catch {
      return null;
    }
  }, [notes, loadNotes]);

  const updateNote = useCallback(async (id: number, title: string, content: string) => {
    setNoteSaving(true);
    try {
      await saveNote(id, title, content);
      setSelectedNote(prev => prev && prev.id === id ? { ...prev, title, content } : prev);
      await loadNotes();
    } finally {
      setNoteSaving(false);
    }
  }, [loadNotes]);

  const removeNote = useCallback(async (id: number) => {
    const ok = await confirm('確定要刪除此筆記？', { title: '刪除筆記', kind: 'warning' });
    if (!ok) return;
    await deleteNote(id);
    setSelectedNote(prev => prev?.id === id ? null : prev);
    await loadNotes();
  }, [loadNotes]);

  return {
    notes,
    selectedNote,
    noteSaving,
    loadNotes,
    selectNote,
    addNote,
    updateNote,
    removeNote,
  };
}
