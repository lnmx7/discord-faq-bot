require('dotenv').config();
const fs = require('fs');
const path = require('path');
const {
  Client, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits, REST, Routes, SlashCommandBuilder,
} = require('discord.js');

const DATA_FILE = path.join(__dirname, 'data.json');
const KEY_MAX = 30;
const ANSWER_MAX = 1000;
const EPHEMERAL = { flags: MessageFlags.Ephemeral };

const loadData = () => {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { return { guilds: {} }; }
};
const saveData = (data) => fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
const guildFaqs = (data, guildId) => (data.guilds[guildId] ??= {});

const nameOption = (o) => o.setName('name').setDescription('اسم السؤال').setAutocomplete(true).setRequired(true);

const commands = [
  new SlashCommandBuilder()
    .setName('faq')
    .setDescription('عرض جواب سؤال متكرر')
    .addStringOption(nameOption),
  new SlashCommandBuilder()
    .setName('faq-list')
    .setDescription('عرض كل الأسئلة المتكررة'),
  new SlashCommandBuilder()
    .setName('faq-set')
    .setDescription('إضافة أو تعديل سؤال متكرر')
    .addStringOption((o) => o.setName('name').setDescription('اسم السؤال (قصير)').setMaxLength(KEY_MAX).setRequired(true))
    .addStringOption((o) => o.setName('answer').setDescription('الجواب').setMaxLength(ANSWER_MAX).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName('faq-remove')
    .setDescription('حذف سؤال متكرر')
    .addStringOption(nameOption)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
].map((c) => c.toJSON());

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  console.log(`Logged in as ${c.user.tag}`);
  const rest = new REST().setToken(process.env.DISCORD_TOKEN);
  const route = process.env.GUILD_ID
    ? Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID)
    : Routes.applicationCommands(process.env.CLIENT_ID);
  await rest.put(route, { body: commands });
  console.log('Slash commands registered');
});

client.on(Events.InteractionCreate, async (i) => {
  if (!i.guildId) return;
  try {
    if (i.isAutocomplete() && i.commandName === 'faq') {
      const typed = i.options.getFocused().trim().toLowerCase();
      const keys = Object.keys(loadData().guilds[i.guildId] ?? {}).filter((k) => k.includes(typed)).slice(0, 25);
      return await i.respond(keys.map((k) => ({ name: k, value: k })));
    }
    if (!i.isChatInputCommand()) return;

    const data = loadData();
    const faqs = guildFaqs(data, i.guildId);
    const key = (i.options.getString('name') ?? '').trim().toLowerCase();

    if (i.commandName === 'faq') {
      if (!Object.hasOwn(faqs, key)) return await i.reply({ content: 'ما لقيت هذا السؤال.', ...EPHEMERAL });
      return await i.reply({ content: faqs[key], allowedMentions: { parse: [] } });
    }

    if (i.commandName === 'faq-list') {
      const keys = Object.keys(faqs);
      if (!keys.length) return await i.reply({ content: 'ما فيه أسئلة متكررة بعد.', ...EPHEMERAL });
      return await i.reply({ content: keys.map((k) => `- ${k}`).join('\n'), ...EPHEMERAL });
    }

    if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return await i.reply({ content: 'تحتاج صلاحية إدارة السيرفر.', ...EPHEMERAL });
    }

    if (i.commandName === 'faq-set') {
      const answer = i.options.getString('answer', true).trim();
      if (!key || !answer) return await i.reply({ content: 'الاسم والجواب لازم يكونون غير فاضيين.', ...EPHEMERAL });
      faqs[key] = answer;
      saveData(data);
      return await i.reply({ content: `تم حفظ السؤال "${key}".`, ...EPHEMERAL });
    }

    if (i.commandName === 'faq-remove') {
      if (!Object.hasOwn(faqs, key)) return await i.reply({ content: 'ما لقيت هذا السؤال.', ...EPHEMERAL });
      delete faqs[key];
      saveData(data);
      return await i.reply({ content: 'تم حذف السؤال.', ...EPHEMERAL });
    }
  } catch (err) {
    console.error(err);
  }
});

if (!process.env.DISCORD_TOKEN) throw new Error('ضع DISCORD_TOKEN في ملف .env');
client.login(process.env.DISCORD_TOKEN);
