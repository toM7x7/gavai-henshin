'use client';
import Link from 'next/link';
import {isMuted} from '../../lib/audio';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import './lab.css';

const Editor=dynamic(()=>import('./Editor'),{ssr:false,loading:()=> <main className="lab">SUIT LAB　/　準備中</main>});
export default function Lab() {
  return <Editor isMuted={isMuted} navigation={<><Link href="/">GAVAI　/　HENSHIN</Link><Link href="/forge" prefetch={false}>別の鎧を鍛造（入力文も公開）↗</Link></>}
    referenceImage={<Image src="/lab/screen-study.png" width={1536} height={1024} alt="左から守護、疾風、甲虫のデザイン案。3Dの出力とは異なります。" unoptimized/>}/>;
}
