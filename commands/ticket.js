const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  Colors,
} = require("discord.js");
const fs = require("fs");
const path = require("path");
const { AttachmentBuilder } = require("discord.js");
const { fetch } = require('undici'); // استخدم undici بدلاً من node-fetch
const dataPath = path.join(__dirname, "..", "data");
const sectionsPath = path.join(dataPath, "sections.json");

if (!fs.existsSync(dataPath)) {
  fs.mkdirSync(dataPath, { recursive: true });
}
const loadSections = () => {
  try {
    if (!fs.existsSync(sectionsPath)) {
      fs.writeFileSync(sectionsPath, "[]", "utf-8");
      return [];
    }
    return JSON.parse(fs.readFileSync(sectionsPath, "utf-8"));
  } catch (error) {
    console.error("Error loading sections:", error);
    return [];
  }
};

const saveSections = (sections) => {
  try {
    fs.writeFileSync(sectionsPath, JSON.stringify(sections, null, 2), "utf-8");
    return true;
  } catch (error) {
    console.error("Error saving sections:", error);
    return false;
  }
};

async function safeReply(interaction, response) {
  try {
    if (interaction.replied) {
      return await interaction.followUp({ ...response, ephemeral: true });
    }
    if (interaction.deferred) {
      return await interaction.editReply(response);
    }
    return await interaction.reply({ ...response, ephemeral: true });
  } catch (error) {
    if (error.code === 10062) {
      console.log("Interaction expired, could not send response");
      return;
    }
    console.error("Failed to send response:", error);
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("ticket")
    .setDescription("نظام إدارة التذاكر")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand((sub) =>
      sub
        .setName("add_section")
        .setDescription("إضافة قسم تذاكر جديد")
        .addStringOption((o) =>
          o.setName("section").setDescription("اسم القسم").setRequired(true),
        )
        .addRoleOption((o) =>
          o
            .setName("role")
            .setDescription("الرتبة المسؤولة عن القسم")
            .setRequired(true),
        )
        .addStringOption((o) =>
          o
            .setName("type")
            .setDescription("نوع الواجهة")
            .addChoices(
              { name: "زر", value: "button" },
              { name: "قائمة", value: "menu" },
            )
            .setRequired(true),
        )
        .addStringOption((o) =>
          o
            .setName("image")
            .setDescription("رابط صورة الإيمبد")
            .setRequired(false),
        )
        .addStringOption((o) =>
          o.setName("emoji").setDescription("إيموجي القسم").setRequired(false),
        )
        .addChannelOption((o) =>
          o
            .setName("category")
            .setDescription("الفئة (كاتيجوري) التي تُنشأ فيها التذاكر")
            .setRequired(false),
        )
        .addChannelOption((o) =>
          o
            .setName("archive")
            .setDescription("قناة الأرشيف للتذاكر المغلقة")
            .setRequired(false),
        ),
    )

    .addSubcommand((sub) =>
      sub
        .setName("edit_settings")
        .setDescription("تعديل إعدادات قسم")
        .addStringOption((o) =>
          o.setName("section").setDescription("اسم القسم").setRequired(true),
        )
        .addStringOption((o) =>
          o.setName("line").setDescription("نص السطر").setRequired(false),
        )
        .addChannelOption((o) =>
          o
            .setName("category")
            .setDescription("فئة القنوات")
            .setRequired(false),
        )
        .addChannelOption((o) =>
          o
            .setName("archive")
            .setDescription("قناة الأرشيف")
            .setRequired(false),
        )
        .addStringOption((o) =>
          o
            .setName("button_name")
            .setDescription("اسم الزر/القائمة")
            .setRequired(false),
        )
        .addStringOption((o) =>
          o
            .setName("button_emoji")
            .setDescription("إيموجي الزر/القائمة")
            .setRequired(false),
        )
        .addStringOption((o) =>
          o
            .setName("button_image")
            .setDescription("رابط صورة الزر")
            .setRequired(false),
        )
        .addStringOption((o) =>
          o
            .setName("message_link")
            .setDescription("رابط رسالة واجهة التذاكر (اختياري)")
            .setRequired(false),
        ),
    )

    .addSubcommand((sub) =>
      sub
        .setName("delete_section")
        .setDescription("حذف قسم تذاكر")
        .addStringOption((o) =>
          o.setName("section").setDescription("اسم القسم").setRequired(true),
        ),
    )

    .addSubcommand((sub) =>
      sub
        .setName("setup")
        .setDescription("إرسال واجهة التذاكر")
        .addChannelOption((o) =>
          o
            .setName("channel")
            .setDescription("القناة المستهدفة")
            .setRequired(true),
        )
        .addStringOption((o) =>
          o
            .setName("section")
            .setDescription("الأقسام المطلوبة (افصل بفاصلة)")
            .setRequired(false),
        ),
    )

    .addSubcommand((sub) =>
      sub.setName("help").setDescription("عرض مساعدة الأوامر"),
    )

    .addSubcommand((sub) =>
      sub
        .setName("list_sections")
        .setDescription("عرض جميع الأقسام أو تفاصيل قسم محدد")
        .addStringOption((o) =>
          o
            .setName("section")
            .setDescription("اسم القسم (اختياري)")
            .setRequired(false),
        ),
    ),

  async execute(interaction) {
    try {
      if (!interaction.replied && !interaction.deferred) {
        await interaction.deferReply({ ephemeral: true });
      }

      if (
        !interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers)
      ) {
        return await safeReply(interaction, {
          content: "⛔ | ليس لديك صلاحيات كافية!",
        });
      }

      const sections = loadSections();
      const sub = interaction.options.getSubcommand();

      if (sub === "add_section") {
        const name = interaction.options.getString("section");
        if (sections.some((s) => s.name === name)) {
          return await safeReply(interaction, {
            content: "❌ القسم موجود بالفعل!",
          });
        }

        const newSection = {
          id: name.toLowerCase().replace(/\s+/g, "-"),
          name,
          role: interaction.options.getRole("role").id,
          type: interaction.options.getString("type"),
          image: interaction.options.getString("image"),
          emoji: interaction.options.getString("emoji"),
          category: interaction.options.getChannel("category")?.id || null,
          archive: interaction.options.getChannel("archive")?.id || null,
          line: "يرجى الانتظار حتى يرد عليك أحد المسؤولين",
          createdAt: new Date().toISOString(),
        };

        sections.push(newSection);
        saveSections(sections);
        await safeReply(interaction, {
          content: `✅ تم إنشاء قسم "${name}" بنجاح`,
        });
      } else if (sub === "edit_settings") {
        const name = interaction.options.getString("section");
        const section = sections.find((s) => s.name === name);
        if (!section) {
          return await safeReply(interaction, {
            content: "❌ القسم غير موجود!",
          });
        }

        const updates = {
          line: interaction.options.getString("line"),
          category: interaction.options.getChannel("category")?.id,
          archive: interaction.options.getChannel("archive")?.id,
          button_name: interaction.options.getString("button_name"),
          button_emoji: interaction.options.getString("button_emoji"),
          button_image: interaction.options.getString("button_image"),
        };

        Object.keys(updates).forEach((key) => {
          if (updates[key] !== undefined && updates[key] !== null) {
            section[key] = updates[key];
          }
        });

        const messageLink = interaction.options.getString("message_link");
        if (messageLink) {
          const match = messageLink.match(/channels\/\d+\/(\d+)\/(\d+)/);
          if (match) {
            section.channelId = match[1];
            section.messageId = match[2];
          }
        }

        section.updatedAt = new Date().toISOString();
        saveSections(sections);

        if (section.channelId && section.messageId) {
          try {
            const targetChannel = await interaction.guild.channels.fetch(section.channelId);
            const targetMsg = await targetChannel.messages.fetch(section.messageId);

            const filtered = sections.filter(s => s.channelId === section.channelId && s.messageId === section.messageId);

            const buttons = filtered
              .filter((s) => s.type === "button")
              .map((s) => {
                const btn = new ButtonBuilder()
                  .setCustomId(`ticket-${s.id}`)
                  .setLabel(s.button_name || s.name)
                  .setStyle(ButtonStyle.Secondary);
                const emoji = s.button_emoji || s.emoji;
                if (emoji) btn.setEmoji(emoji);
                return btn;
              });

            const menus = filtered
              .filter((s) => s.type === "menu")
              .map((s) => {
                const option = {
                  label: s.button_name || s.name,
                  value: s.id,
                };
                const emoji = s.button_emoji || s.emoji;
                if (emoji) option.emoji = emoji;
                return option;
              });

            const rows = [];
            for (let i = 0; i < buttons.length; i += 5) {
              rows.push(
                new ActionRowBuilder().addComponents(buttons.slice(i, i + 5)),
              );
            }

            if (menus.length > 0) {
              const menu = new StringSelectMenuBuilder()
                .setCustomId("ticket-menu")
                .setPlaceholder("اختر نوع التذكرة")
                .addOptions(menus);
              rows.push(new ActionRowBuilder().addComponents(menu));
            }

            const firstWithSettings = filtered.find(
              (s) => s.button_image || s.image
            );
            const imageUrl =
              firstWithSettings?.button_image || firstWithSettings?.image;

            const files = [];
            if (imageUrl) {
              try {
                const response = await fetch(imageUrl);
                if (response.ok) {
                  const buffer = Buffer.from(await response.arrayBuffer());
                  const fileName = imageUrl.split("/").pop().split("?")[0] || "image.png";
                  files.push(new AttachmentBuilder(buffer, { name: fileName }));
                }
              } catch (e) {
              }
            }

            await targetMsg.edit({
              content: "@everyone",
              files: files,
              components: rows,
              allowedMentions: { parse: ["everyone"] },
            });
          } catch (e) {
            console.error("فشل تحديث رسالة الواجهة:", e);
          }
        }

        await safeReply(interaction, {
          content: `✅ تم تحديث إعدادات "${name}"`,
        });
      } else if (sub === "delete_section") {
        const name = interaction.options.getString("section");
        const updatedSections = sections.filter((s) => s.name !== name);

        if (updatedSections.length === sections.length) {
          return await interaction.editReply({
            content: "❌ هذا القسم غير موجود.",
          });
        }

        if (saveSections(updatedSections)) {
          await interaction.editReply({
            content: `✅ تم حذف القسم **${name}**.`,
          });
        } else {
          await interaction.editReply({ content: "❌ فشل في حذف القسم." });
        }

} else if (sub === "setup") {
  const channel = interaction.options.getChannel("channel");

  if (!channel.isTextBased()) {
    return await safeReply(interaction, {
      content: "❌ القناة يجب أن تكون نصية!",
    });
  }

  const me = interaction.guild.members.me;
  if (!channel.permissionsFor(me).has(["ViewChannel", "SendMessages"])) {
    return await safeReply(interaction, {
      content: "❌ لا أملك الصلاحيات المطلوبة!",
    });
  }

  let filtered = sections;
  const sectionInput = interaction.options.getString("section");

  if (sectionInput) {
    const names = sectionInput.split(",").map((s) => s.trim());
    filtered = sections.filter((s) => names.includes(s.name));

    if (filtered.length === 0) {
      return await safeReply(interaction, {
        content: "❌ لا توجد أقسام مطابقة!",
      });
    }
  }

  const buttons = filtered
    .filter((s) => s.type === "button")
    .map((s) => {
      const btn = new ButtonBuilder()
        .setCustomId(`ticket-${s.id}`)
        .setLabel(s.button_name || s.name)
        .setStyle(ButtonStyle.Secondary);
      const emoji = s.button_emoji || s.emoji;
      if (emoji) btn.setEmoji(emoji);
      return btn;
    });

  const menus = filtered
    .filter((s) => s.type === "menu")
    .map((s) => {
      const option = {
        label: s.button_name || s.name,
        value: s.id,
      };
      const emoji = s.button_emoji || s.emoji;
      if (emoji) option.emoji = emoji;
      return option;
    });

  const rows = [];
  for (let i = 0; i < buttons.length; i += 5) {
    rows.push(
      new ActionRowBuilder().addComponents(buttons.slice(i, i + 5))
    );
  }

  if (menus.length > 0) {
    const menu = new StringSelectMenuBuilder()
      .setCustomId("ticket-menu")
      .setPlaceholder("اختر نوع التذكرة")
      .addOptions(menus);

    rows.push(new ActionRowBuilder().addComponents(menu));
  }

  if (rows.length === 0) {
    return await safeReply(interaction, {
      content: "❌ لا توجد عناصر لعرضها!",
    });
  }

  const firstWithSettings = filtered.find(
    (s) => s.image || s.button_image
  );
  const imageUrl = firstWithSettings?.button_image || firstWithSettings?.image;

  try {
    let sentMsg;
    if (imageUrl) {
      const { AttachmentBuilder } = require("discord.js");
      const attachment = new AttachmentBuilder(imageUrl, { name: "ticket.png" });

      sentMsg = await channel.send({
        content: "@everyone",
        files: [attachment],
        components: rows,
        allowedMentions: { parse: ["everyone"] },
      });
    } else {
      sentMsg = await channel.send({
        content: "@everyone لفتح تذكرة، اختر من العناصر التالية:",
        components: rows,
        allowedMentions: { parse: ["everyone"] },
      });
    }

    filtered.forEach((section) => {
      section.messageId = sentMsg.id;
      section.channelId = channel.id;
    });
    saveSections(sections);

  } catch (err) {
    console.error("فشل إرسال الصورة:", err);
    await channel.send({
      content: "@everyone لفتح تذكرة، اختر من العناصر التالية:",
      components: rows,
      allowedMentions: { parse: ["everyone"] },
    });
  }

  await safeReply(interaction, {
    content: `✅ تم إرسال الواجهة إلى ${channel}`,
  });


      } else if (sub === "help") {
        const embed = new EmbedBuilder()
          .setTitle("🎫 نظام التذاكر - المساعدة التفصيلية")
          .setColor(Colors.Blue)
          .setDescription(
            [
              "هذا النظام يسمح بإنشاء أقسام للتذاكر وإدارة واجهات الفتح والتعديل.",
              "جميع الأوامر التالية تعمل مع `/ticket` وتحتاج صلاحية **Moderate Members**.",
            ].join("\n"),
          )
          .addFields(
            {
              name: "1) /ticket add_section — إنشاء قسم جديد",
              value:
                [
                  "• **الوصف:** إنشاء سكشن جديد يظهر كزر أو داخل قائمة.",
                  "• **الخيارات:**",
                  "  - `section` *(نصي/إجباري)*: اسم القسم كما سيظهر للمستخدمين.",
                  "  - `role` *(رتبة/إجباري)*: الرتبة المسؤولة عن متابعة التذاكر.",
                  "  - `type` *(اختيارات/إجباري)*: `button` لزر أو `menu` لقائمة.",
                  "  - `image` *(رابط/اختياري)*: صورة للإيمبد أو الشاشة.",
                  "  - `emoji` *(نص/اختياري)*: إيموجي يعرض بجانب الاسم.",
                  "  - `category` *(قناة/اختياري)*: **فئة** (Category) لإنشاء قنوات التذاكر داخلها.",
                  "  - `archive` *(قناة/اختياري)*: قناة **نصية** لنقل أرشيف المحادثات بعد الإغلاق.",
                  "• **مثال:** `add_section section:دعم فني role:@Support type:button emoji:🎫 category:#التذاكر archive:#أرشيف-التذاكر`",
                ].join("\n"),
              inline: false,
            },
            {
              name: "2) /ticket edit_settings — تعديل إعدادات قسم",
              value:
                [
                  "• **الوصف:** تعديل خصائص سكشن موجود.",
                  "• **الخيارات:**",
                  "  - `section` *(نصي/إجباري)*: اسم السكشن المطلوب تعديله.",
                  "  - `line` *(نصي/اختياري)*: نص يظهر داخل التذكرة للمستخدم.",
                  "  - `category` *(قناة/اختياري)*: فئة القنوات لإنشاء قنوات التذاكر.",
                  "  - `archive` *(قناة/اختياري)*: قناة الأرشيف للتذاكر المغلقة.",
                  "  - `button_name` *(نصي/اختياري)*: اسم الزر/عنصر القائمة المعروض.",
                  "  - `button_emoji` *(نصي/اختياري)*: إيموجي للزر/العنصر.",
                  "  - `button_image` *(رابط/اختياري)*: صورة خاصة بالزر/العنصر.",
                  "  - `message_link` *(رابط/اختياري)*: رابط رسالة واجهة التذاكر لتحديثها تلقائياً.",
                  "• **مثال:** `edit_settings section:دعم فني button_name:فتح تذكرة line:سيتم خدمتك قريبًا category:#التذاكر message_link:https://discord.com/channels/123/456/789`",
                ].join("\n"),
              inline: false,
            },
            {
              name: "3) /ticket delete_section — حذف قسم",
              value:
                [
                  "• **الوصف:** حذف سكشن نهائيًا من النظام.",
                  "• **الخيار:**",
                  "  - `section` *(نصي/إجباري)*: اسم السكشن المراد حذفه.",
                  "• **مثال:** `delete_section section:دعم فني`",
                ].join("\n"),
              inline: false,
            },
            {
              name: "4) /ticket setup — إرسال واجهة التذاكر",
              value:
                [
                  "• **الوصف:** يرسل زر/قائمة فتح التذاكر في قناة محددة.",
                  "• **الخيارات:**",
                  "  - `channel` *(قناة/إجباري)*: القناة المستهدفة (نصية).",
                  "  - `section` *(نصي/اختياري)*: أسماء سكشنات محددة مفصولة بفواصل لعرضها فقط.",
                  "• **ملاحظات:** إذا وُجدت صور مختلفة لعدة سكشنات، تُستخدم أول صورة متاحة فقط.",
                  "• **مثال:** `setup channel:#فتح-تذكرة section:دعم فني,شكاوي`",
                ].join("\n"),
              inline: false,
            },
            {
              name: "5) /ticket list_sections — عرض الأقسام",
              value:
                [
                  "• **الوصف:** عرض كل السكشنات أو تفاصيل سكشن محدد.",
                  "• **الخيار:**",
                  "  - `section` *(نصي/اختياري)*: لعرض سكشن واحد بالتفصيل.",
                  "• **مثال (قائمة):** `list_sections`",
                  "• **مثال (تفاصيل سكشن):** `list_sections section:دعم فني`",
                ].join("\n"),
              inline: false,
            },
            {
              name: "ملاحظات مهمة",
              value:
                [
                  "• يتم حفظ البيانات في: `data/sections.json`.",
                  "• **category** يجب أن تكون قناة من نوع **Category**؛ و**archive** قناة **نصية**.",
                  "• الصلاحيات: يجب أن يمتلك العضو الأمر صلاحية **Moderate Members**، والبوت يجب أن يملك `ViewChannel` و`SendMessages` في القناة الهدف.",
                  "• لإعادة تسمية سكشن بالكامل، أنصح بحذفه ثم إنشائه باسم جديد (أو أضف لاحقًا أمرًا لإعادة التسمية).",
                ].join("\n"),
              inline: false,
            },
          );

        await safeReply(interaction, { embeds: [embed] });
      } else if (sub === "list_sections") {
        const name = interaction.options.getString("section");

        if (name) {
          const section = sections.find((s) => s.name === name);
          if (!section) {
            return await safeReply(interaction, {
              content: `❌ القسم **${name}** غير موجود.`,
            });
          }

          const embed = new EmbedBuilder()
            .setTitle(`📂 تفاصيل القسم: ${section.name}`)
            .setColor(Colors.Green)
            .addFields(
              { name: "الإسم", value: section.name, inline: true },
              { name: "المعرف", value: section.id, inline: true },
              { name: "الرتبة", value: `<@&${section.role}>`, inline: true },
              { name: "النوع", value: section.type, inline: true },
              { name: "الإيموجي", value: section.emoji || "❌ لا يوجد", inline: true },
              { name: "الصورة", value: section.image || "❌ لا يوجد", inline: false },
              { name: "الفئة", value: section.category ? `<#${section.category}>` : "❌ غير محدد", inline: true },
              { name: "الأرشيف", value: section.archive ? `<#${section.archive}>` : "❌ غير محدد", inline: true },
              { name: "النص", value: section.line || "❌ لا يوجد", inline: false },
            )
            .setFooter({ text: `تاريخ الإنشاء: ${section.createdAt}` });

          await safeReply(interaction, { embeds: [embed] });
        } else {
          if (sections.length === 0) {
            return await safeReply(interaction, {
              content: "❌ لا توجد أقسام حالياً.",
            });
          }

          const embed = new EmbedBuilder()
            .setTitle("📋 جميع الأقسام")
            .setColor(Colors.Blue)
            .setDescription(
              sections.map((s, i) => `**${i + 1}.** ${s.name} (${s.type})`).join("\n"),
            );

          await safeReply(interaction, { embeds: [embed] });
        }
      }
    } catch (error) {
      console.error("Error in ticket command:", error);

      if (error.code === 10062) {
        console.log("Interaction expired, skipping error response");
        return;
      }

      await safeReply(interaction, { content: "❌ حدث خطأ أثناء التنفيذ!" });
    }
  },
};