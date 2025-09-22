const { 
Client,
Collection,
GatewayIntentBits, 
EmbedBuilder,
REST,
Routes, 
ActionRowBuilder, 
ButtonBuilder, 
ButtonStyle, 
Events,
AttachmentBuilder } = require('discord.js');
const fs = require('fs'); 
const path = require('path'); 
const { QuickDB } = require("quick.db");
const config = require('./config.json'); 

const client = new Client({ 
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
    ] 
});


const inviteCache = new Collection();
client.commands = new Collection();

const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const commandOrArray = require(filePath);

    if (Array.isArray(commandOrArray)) {
        for (const cmd of commandOrArray) {
            if (!cmd.data || !cmd.data.name) continue;
            client.commands.set(cmd.data.name, cmd);
        }
    } else {
        if (!commandOrArray.data || !commandOrArray.data.name) continue;
        client.commands.set(commandOrArray.data.name, commandOrArray);
    }
}

client.once('ready', async () => {
    console.log(`
                 Made by S0S Studio
             https://discord.gg/9T7UHyU39g
  ⚡Bot is starting... ${client.user.tag}
  🤖Bot is online ${client.user.tag}`);
    

    try {
        const rest = new REST({ version: '10' }).setToken(config.token);
        const commands = Array.from(client.commands.values()).map(cmd => cmd.data.toJSON());
        
        console.log('⏳ جاري تسجيل الأوامر...');
        
        await rest.put(
            Routes.applicationCommands(client.application.id),
            { body: commands }
        );
        
        console.log('✅ تم تسجيل الأوامر بنجاح!');
    } catch (error) {
        console.error('❌ فشل في تسجيل الأوامر:', error);
    }
});

client.on('guildCreate', async (guild) => {
  const rest = new REST({ version: '10' }).setToken(config.token);
  const commands = Array.from(client.commands.values()).map(cmd => cmd.data.toJSON());

  try {
    await rest.put(
      Routes.applicationGuildCommands(client.user.id, guild.id),
      { body: commands }
    );
    console.log(`✅ تم تسجيل الأوامر في سيرفر جديد: ${guild.name}`);
  } catch (err) {
    console.error(`❌ خطأ أثناء تسجيل الأوامر في سيرفر: ${guild.name}`, err);
  }
});

client.on('interactionCreate', async interaction => {
    if (interaction.isChatInputCommand()) {
        const command = client.commands.get(interaction.commandName);
        if (!command) return;
try {
    await command.execute(interaction);
} catch (error) {
    console.error(error);
    if (interaction.deferred || interaction.replied) {
        await interaction.editReply({ content: 'There was an error while executing this command!', ephemeral: true });
    } else {
        await interaction.reply({ content: 'There was an error while executing this command!', ephemeral: true });
    }
    return; 
}}
});

          
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isButton() && !interaction.isStringSelectMenu()) return;

  const sectionsPath = path.join(__dirname, 'data', 'sections.json');
  const sections = JSON.parse(fs.readFileSync(sectionsPath, 'utf-8'));

  // --------- عند إنشاء التذكرة --------- //
  if (
    (interaction.isButton() && interaction.customId.startsWith('ticket-')) ||
    (interaction.isStringSelectMenu() && interaction.customId === 'ticket-menu')
  ) {
    await interaction.deferReply({ ephemeral: true });

    let sectionId;
    if (interaction.isButton()) {
      sectionId = interaction.customId.replace('ticket-', '');
    } else if (interaction.isStringSelectMenu()) {
      sectionId = interaction.values[0];
    }

    const section = sections.find(s => s.id === sectionId);
    if (!section) return interaction.editReply({ content: '❌ هذا القسم غير موجود.' });
    if (!section.category) return interaction.editReply({ content: '❌ لم يتم تعيين كاتيجوري لهذا القسم.' });

    const existingChannel = interaction.guild.channels.cache.find(c =>
      c.name.includes(interaction.user.id) && c.parentId === section.category
    );
    if (existingChannel) {
      return interaction.editReply({ content: '📁 لديك تذكرة مفتوحة مسبقًا.' });
    }

    const embed = new EmbedBuilder()
      .setTitle(`🎫 تذكرة قسم ${section.name}`)
      .setDescription(section.line)
      .setColor('#cf7a15');

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('claim-ticket').setLabel('استلام التذكرة').setStyle(ButtonStyle.Success).setEmoji('🙋‍♂️'),
      new ButtonBuilder().setCustomId('close-ticket').setLabel('إغلاق التذكرة').setStyle(ButtonStyle.Danger).setEmoji('🔒')
    );

    const parentChannel = interaction.guild.channels.cache.get(section.category);
    const ticketName = `ticket-${interaction.user.username}-${section.id}`.toLowerCase();
    let ticketChannel;

    if (parentChannel && parentChannel.type === 15) { // Forum
      ticketChannel = await parentChannel.threads.create({
        name: ticketName,
        message: {
          content: `<@${interaction.user.id}> ${section.role ? `<@&${section.role}>` : ''}`,
          embeds: [embed],
          components: [buttons]
        }
      });
    } else {
      ticketChannel = await interaction.guild.channels.create({
        name: ticketName,
        parent: section.category,
        topic: `sectionId:${section.id}`,
        permissionOverwrites: [
          { id: interaction.guild.roles.everyone.id, deny: ['ViewChannel'] },
          { id: interaction.user.id, allow: ['ViewChannel', 'SendMessages'] },
          ...(section.role ? [{ id: section.role, allow: ['ViewChannel', 'SendMessages'] }] : [])
        ]
      });

      await ticketChannel.send({
        content: `<@${interaction.user.id}> ${section.role ? `<@&${section.role}>` : ''}`,
        embeds: [embed],
        components: [buttons]
      });
    }

    return interaction.editReply({ content: `✅ تم إنشاء تذكرتك: ${ticketChannel}` });
  }

  let sectionId = interaction.channel.topic?.match(/sectionId:(\w+)/)?.[1];
  if (!sectionId) {
    sectionId = interaction.channel.name.split('-').pop();
  }
  const section = sections.find(s => s.id === sectionId);

  const hasRole = section && interaction.member.roles.cache.has(section.role);
  const isTicketOwner = interaction.channel.name.includes(interaction.user.id);

  // زر استلام التذكرة
  if (interaction.customId === 'claim-ticket') {
    if (!hasRole && !isTicketOwner) {
      return interaction.reply({ content: '❌ ليس لديك صلاحية استلام هذه التذكرة.', ephemeral: true });
    }

    await interaction.channel.setTopic(`Ticket claimed by: ${interaction.user.id}`);
    const message = interaction.message;
    const newButtons = ActionRowBuilder.from(message.components[0]).components.filter(btn => btn.data.custom_id !== 'claim-ticket');

    await message.edit({ components: [new ActionRowBuilder().addComponents(newButtons)] });
    const claimEmbed = new EmbedBuilder().setDescription(`✅ تم استلام التذكرة بواسطة <@${interaction.user.id}>`).setColor('#cf7a15');
    return interaction.reply({ embeds: [claimEmbed] });
  }

  // زر اغلاق التذكرة
 if (interaction.customId === "close-ticket") {
  if (!hasRole && !isTicketOwner) {
    return interaction.reply({ content: "❌ ليس لديك صلاحية إغلاق هذه التذكرة.", ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });
  await interaction.message.edit({ components: [] });

  const closeEmbed = new EmbedBuilder()
    .setDescription(`🔒 سيتم حفظ وإغلاق هذه التذكرة خلال 10 ثواني...`)
    .setColor("#cf7a15");
  await interaction.channel.send({ embeds: [closeEmbed] });

  const fetchedMessages = await interaction.channel.messages.fetch({ limit: 100 });
  const messages = Array.from(fetchedMessages.values()).reverse();

  let log = `📁 سجل تذكرة: ${interaction.channel.name}\n`;
  log += `🆔 معرف التذكرة: ${interaction.channel.id}\n`;
  log += `📅 تاريخ الإنشاء: ${new Date(interaction.channel.createdTimestamp).toLocaleString()}\n`;
  log += "----------------------------------------\n";

  for (const msg of messages) {
    const content = msg.content
      .replace(/<@!?(\d+)>/g, (m, id) => {
        const user = interaction.guild.members.cache.get(id);
        return user ? `@${user.user.username}` : m;
      })
      .replace(/<@&(\d+)>/g, (m, id) => {
        const role = interaction.guild.roles.cache.get(id);
        return role ? `@${role.name}` : m;
      });

    const attachments =
      msg.attachments.size > 0
        ? `\n📎 مرفقات: ${Array.from(msg.attachments.values()).map(a => a.url).join(", ")}`
        : "";

    log += `[${msg.author.tag} | ${new Date(msg.createdTimestamp).toLocaleString()}]: ${content}${attachments}\n`;
  }

  const ticketOwner = interaction.channel.topic?.match(/\d{17,}/)?.[0] || interaction.channel.name.split("-").pop();
  const ticketOpener = ticketOwner ? `<@${ticketOwner}>` : "غير معروف";

  const ticketClaimerMatch = interaction.channel.topic?.match(/Ticket claimed by: (\d{17,})/);
  const ticketClaimer = ticketClaimerMatch ? `<@${ticketClaimerMatch[1]}>` : "لم يتم استلامها";

  const ticketCloser = `<@${interaction.user.id}>`;

  const openTime = `<t:${Math.floor(interaction.channel.createdTimestamp / 1000)}:F>`;
  const claimTime = ticketClaimerMatch ? `<t:${Math.floor(Date.now() / 1000)}:F>` : "—";
  const closeTime = `<t:${Math.floor(Date.now() / 1000)}:F>`;

  const fileName = `ticket-${interaction.channel.id}-${Date.now()}.txt`;
  const filePath = path.join(__dirname, fileName);
  fs.writeFileSync(filePath, log, "utf8");

  const embed = new EmbedBuilder()
    .setTitle(`📁 تذكرة ${interaction.channel.name}`)
    .setColor("#cf7a15")
    .addFields(
      { name: "👤 Ticket opener", value: ticketOpener, inline: true },
      { name: "🛠️ Recipient", value: ticketClaimer, inline: true },
      { name: "🔒 Ticket closed", value: ticketCloser, inline: true },
      { name: "⏰ Opening time", value: openTime, inline: true },
      { name: "📌 Recipient time", value: claimTime, inline: true },
      { name: "🕒 Closed time", value: closeTime, inline: true },
      { name: "💬 Number of messages", value: messages.length.toString(), inline: true }
    )
    .setFooter({ text: "سجل التذاكر", iconURL: interaction.guild.iconURL() })
    .setTimestamp();

  if (section && section.archive) {
    const archiveChannel = interaction.guild.channels.cache.get(section.archive);
    if (archiveChannel) {
      await archiveChannel.send({
        embeds: [embed],
        files: [{ attachment: filePath, name: fileName }]
      });
    }
  }

  fs.unlink(filePath, () => {});

  await interaction.editReply({
    content: "✅ تم حفظ سجل التذكرة وإرسالها إلى الأرشيف، وسيتم إغلاقها خلال 10 ثواني.",
    ephemeral: true,
  });

  setTimeout(async () => {
    try {
      if (interaction.channel.deletable) {
        await interaction.channel.delete(`تم الإغلاق بواسطة ${interaction.user.tag}`);
      }
    } catch (finalError) {
      console.error("Error during final close:", finalError);
    }
  }, 10000);
}
});

client.login(config.token);