'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import styles from './landing.module.css';

const IDEAS = ['90s pop', 'Capital cities', 'The Office', 'Dinosaurs', 'Disney films', 'The periodic table', 'Premier League', 'Space'];

/** "Make a quiz about ___": sends the topic to the studio, which opens Generate with AI with it filled in. */
export default function TopicStart({ id, tone = 'light' }: { id: string; tone?: 'light' | 'dark' }) {
  const router = useRouter();
  const [topic, setTopic] = useState('');
  const [idea, setIdea] = useState(0);

  // The placeholder suggests a different topic every few seconds until something is typed.
  useEffect(() => {
    if (topic) return;
    const t = setInterval(() => setIdea(n => (n + 1) % IDEAS.length), 2600);
    return () => clearInterval(t);
  }, [topic]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = topic.trim();
    router.push(t ? `/host?ai=${encodeURIComponent(t)}` : '/host?ai');
  };

  return (
    <form className={`${styles.topic} ${tone === 'dark' ? styles.topicDark : ''}`} onSubmit={submit}>
      <label htmlFor={id}>Make a quiz about</label>
      <input id={id} value={topic} onChange={e => setTopic(e.target.value)} maxLength={200} placeholder={IDEAS[idea]} autoComplete="off" />
      <button type="submit">Write it <span aria-hidden>→</span></button>
    </form>
  );
}
