-- Isekai University - Fast Duplicate Cleanup & Cross-Series Disambiguation
-- Generated: 2026-12-02T12:51:32.694Z
-- Jalankan file ini di Neon SQL Editor jika kamu SUDAH menjalankan seed sebelumnya.

-- Step 1: Upgrade 11 overlapping starter characters with official AniList portraits
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b40-MNypXsxSRb1R.png' WHERE id = 'an-luffy' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b127691-9zqh1xpIubn7.png' WHERE id = 'an-gojo' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b176754-PCnpqIOkjhFk.png' WHERE id = 'an-frieren' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b138100-4Li0tWRCa5bQ.png' WHERE id = 'meme-anya' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b4004-w0OtWuvjhftG.png' WHERE id = 'meme-dio' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b257562-Ru35NYPfsqhY.png' WHERE id = 'meme-bocchi' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b169504-3zEJa7EJGryQ.jpg' WHERE id = 'vt-suisei' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b233425-lnVgEzLegxwv.png' WHERE id = 'gi-hutao' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b206017-SsxyG3HOaMdv.jpg' WHERE id = 'vt-gura' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b386545-72C5jbAvXjCT.png' WHERE id = 'gi-furina' AND (image_url IS NULL OR image_url = '');
UPDATE characters SET image_url = 'https://s4.anilist.co/file/anilistcdn/character/large/b245672-3Ehhnue9efnx.png' WHERE id = 'ba-shiroko' AND (image_url IS NULL OR image_url = '');

-- Step 2: Remove the 11 duplicate ani-* IDs (only if not referenced by an active room assignment)
DELETE FROM characters WHERE id IN ('ani-386545', 'ani-176754', 'ani-127691', 'ani-169504', 'ani-257562', 'ani-206017', 'ani-4004', 'ani-40', 'ani-138100', 'ani-245672', 'ani-233425') AND NOT EXISTS (SELECT 1 FROM room_assignments WHERE character_id = characters.id);

-- Step 4: Rename same-name characters from different series to 'Name (Series)'
UPDATE characters SET name = 'Jousuke Higashikata (JoJo Part 4)', aliases = ARRAY['Jousuke Higashikata', 'JoJo', 'Josuke Higashikata', 'Jousuke', 'Higashikata']::text[] WHERE id = 'ani-13085';
UPDATE characters SET name = 'Lucy (Cyberpunk: Edgerunners)', aliases = ARRAY['Lucyna Kushinada', 'Lucy']::text[] WHERE id = 'ani-284157';
UPDATE characters SET name = 'Yato (Noragami)', aliases = ARRAY['Yatty', 'Amagiri no Mikoto', 'Jersey', 'Drippy', 'Yato']::text[] WHERE id = 'ani-84677';
UPDATE characters SET name = 'Beatrice (Re:ZERO)', aliases = ARRAY['Beako', 'Betty', 'Campaign Slayer', 'Beatrice']::text[] WHERE id = 'ani-90181';
UPDATE characters SET name = 'Shiro (No Game, No Life)', aliases = ARRAY['『　　』', 'Blank', 'Shiro']::text[] WHERE id = 'ani-82525';
UPDATE characters SET name = 'Tomoe (Kamisama Kiss)', aliases = ARRAY['Tomoe']::text[] WHERE id = 'ani-18344';
UPDATE characters SET name = 'Beatrice (Umineko)', aliases = ARRAY['Beatrice', 'Golden Witch', 'Beatrice the Golden', 'Endless Witch', 'Beato', 'Riiche', 'Milady', 'Princess']::text[] WHERE id = 'ani-10285';
UPDATE characters SET name = 'Eri (My Hero Academia)', aliases = ARRAY['エリ', 'Eri']::text[] WHERE id = 'ani-126093';
UPDATE characters SET name = 'Haku (Spirited Away)', aliases = ARRAY['Haku']::text[] WHERE id = 'ani-385';
UPDATE characters SET name = 'Jousuke Higashikata (JoJo Part 8)', aliases = ARRAY['Jousuke Higashikata', 'Josuke Higashikata', 'Johsuke', 'JoJo', 'Jousuke', 'Higashikata']::text[] WHERE id = 'ani-43778';
UPDATE characters SET name = 'King (The Seven Deadly Sins)', aliases = ARRAY['Grizzly''s Sin of Sloth', 'King of Fairies', 'Fairy King Harlequin', 'Fatty', 'King']::text[] WHERE id = 'ani-83801';
UPDATE characters SET name = 'Kurama (Yu Yu Hakusho)', aliases = ARRAY['Shuichi Minamino (南野秀一)', 'Youko', 'Kurama the Yoko', 'Kurama']::text[] WHERE id = 'ani-731';
UPDATE characters SET name = 'Lucy (Elfen Lied)', aliases = ARRAY['Nyuu', 'Lucy']::text[] WHERE id = 'ani-738';
UPDATE characters SET name = 'Shion (Tensura)', aliases = ARRAY['Samurai', 'Tyrant', 'Immortal', '紫苑', 'Shion']::text[] WHERE id = 'ani-128033';
UPDATE characters SET name = 'Shiro (Deadman Wonderland)', aliases = ARRAY['Shiro']::text[] WHERE id = 'ani-8631';
UPDATE characters SET name = 'Uta (Tokyo Ghoul)', aliases = ARRAY['No Face', 'Uta']::text[] WHERE id = 'ani-88414';
UPDATE characters SET name = 'Adam (Record of Ragnarok)', aliases = ARRAY['No.00000000001', 'Father of Humanity', 'Adam']::text[] WHERE id = 'ani-140637';
UPDATE characters SET name = 'Akashi (The Tatami Galaxy)', aliases = ARRAY['Akashi']::text[] WHERE id = 'ani-31522';
UPDATE characters SET name = 'Alice (PandoraHearts)', aliases = ARRAY['Blood-stained Black Rabbit', 'B-Rabbit', 'Baka Usagi', 'Alice']::text[] WHERE id = 'ani-13836';
UPDATE characters SET name = 'King (One-Punch Man)', aliases = ARRAY['The Strongest Man on Earth', 'King']::text[] WHERE id = 'ani-88907';
UPDATE characters SET name = 'Kurama (Naruto)', aliases = ARRAY['Kyuubi', 'Nine-Tailed Demon Fox', 'Monster Fox', 'Kyuubi no Youko (九尾の妖狐)', 'Kurama']::text[] WHERE id = 'ani-7407';
UPDATE characters SET name = 'Merlin (The Seven Deadly Sins)', aliases = ARRAY['Boar''s Sin of Gluttony', 'Brittania''s Greatest Sorcerer', 'Merlin']::text[] WHERE id = 'ani-89180';
UPDATE characters SET name = 'Morgana (Fata Morgana)', aliases = ARRAY['Morgana']::text[] WHERE id = 'ani-126151';
UPDATE characters SET name = 'Puck (Berserk)', aliases = ARRAY['Justin Bailey', 'Opop Daundaun Lefryte', 'Puck']::text[] WHERE id = 'ani-5060';
UPDATE characters SET name = 'Puck (Re:ZERO)', aliases = ARRAY['Puck']::text[] WHERE id = 'ani-90187';
UPDATE characters SET name = 'Quetzalcoatl (Dragon Maid)', aliases = ARRAY['Lucoa (ルコア)', 'Quetzalcoatl']::text[] WHERE id = 'ani-120975';
UPDATE characters SET name = 'Sakamoto (Nichijou)', aliases = ARRAY['Taisho', 'Sakamoto']::text[] WHERE id = 'ani-41069';
UPDATE characters SET name = 'Sakamoto (Sakamoto Desu ga?)', aliases = ARRAY['Sakamoto']::text[] WHERE id = 'ani-123574';
UPDATE characters SET name = 'Shion (Hell’s Paradise)', aliases = ARRAY['Yamada Asaemon Shion (山田浅ェ門士遠)', 'Shion']::text[] WHERE id = 'ani-137267';
UPDATE characters SET name = 'Shion (No.6)', aliases = ARRAY['Sion', '시온', 'Shion']::text[] WHERE id = 'ani-42307';
UPDATE characters SET name = 'Tanaka (Tanaka-kun)', aliases = ARRAY['Tanaka']::text[] WHERE id = 'ani-89787';
UPDATE characters SET name = 'Tomoe (TSUKIMICHI)', aliases = ARRAY['Mirage Dragon', 'Shen', 'Tomoe']::text[] WHERE id = 'ani-138138';
UPDATE characters SET name = 'Uta (One Piece)', aliases = ARRAY['Uta']::text[] WHERE id = 'ani-270493';
UPDATE characters SET name = 'Haku (Naruto)', aliases = ARRAY['Haku']::text[] WHERE id = 'ani-2039';
UPDATE characters SET name = 'Merlin (Fate/Grand Order)', aliases = ARRAY['Magus of Flowers', 'Merlin']::text[] WHERE id = 'ani-126820';
UPDATE characters SET name = 'Morgana (Persona 5)', aliases = ARRAY['Mona', 'Strange Creature', 'Monster Cat', 'Morgana']::text[] WHERE id = 'ani-122976';
UPDATE characters SET name = 'Quetzalcoatl (Fate/Grand Order)', aliases = ARRAY['Feathered Serpent', 'Kukulkan', 'Quetzalcoatl']::text[] WHERE id = 'ani-153326';
UPDATE characters SET name = 'Adam (NieR:Automata)', aliases = ARRAY['Adam']::text[] WHERE id = 'ani-138299';
UPDATE characters SET name = 'Akashi (Azur Lane)', aliases = ARRAY['IJN Akashi', 'Akashi']::text[] WHERE id = 'ani-130073';
UPDATE characters SET name = 'Alice (Persona 5)', aliases = ARRAY['Alice']::text[] WHERE id = 'ani-69401';
UPDATE characters SET name = 'Eri (BanG Dream!)', aliases = ARRAY['Eri']::text[] WHERE id = 'ani-354107';
UPDATE characters SET name = 'Tanaka (Cyberpunk: Edgerunners)', aliases = ARRAY['Tanaka']::text[] WHERE id = 'ani-287442';
UPDATE characters SET name = 'Yato (Arknights)', aliases = ARRAY['ヤトウ', '야토', 'Yato']::text[] WHERE id = 'ani-294166';
