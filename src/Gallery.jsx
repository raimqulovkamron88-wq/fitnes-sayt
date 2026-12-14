import React, { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { api, sized, onBroken } from './api.js'

export default function Gallery() {
  const [list, setList] = useState([])
  const [open, setOpen] = useState(-1)
  useEffect(() => {
    const load = () => api('/gallery').then(setList).catch(() => {})
    load()
    const socket = io()
    socket.on('gallery', load).on('connect', load)
    return () => socket.close()
  }, [])
  useEffect(() => {
    if (open < 0) return
    const key = e => { if (e.key === 'Escape') setOpen(-1); if (e.key === 'ArrowRight') setOpen(i => (i + 1) % list.length); if (e.key === 'ArrowLeft') setOpen(i => (i - 1 + list.length) % list.length) }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [open, list.length])
  if (!list.length) return null
  return <section id="galereya">
    <h2>Zal va mashg'ulotlar</h2>
    <div className="gallery">
      {list.map((g, i) => <button key={g.id} className="shot" onClick={() => setOpen(i)} aria-label={g.title || 'Rasmni kattalashtirish'}>
        <img src={sized(g.src, 800)} alt={g.title} loading="lazy" onError={onBroken(g)} />
        {g.title && <span>{g.title}</span>}
      </button>)}
    </div>
    {open >= 0 && list[open] && <div className="overlay lightbox" onClick={() => setOpen(-1)}>
      <button className="close" aria-label="Yopish">✕</button>
      <figure onClick={e => e.stopPropagation()}>
        <img src={sized(list[open].src, 1600)} alt={list[open].title} onError={onBroken(list[open])} />
        {(list[open].title || list[open].credit) && <figcaption>{list[open].title}{list[open].credit && <small> · Foto: {list[open].credit} / Unsplash</small>}</figcaption>}
      </figure>
    </div>}
  </section>
}
