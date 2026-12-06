-- openxml.lua
-- Copyright (C) 2024 Posit Software, PBC

local function openXmlPara(para, spacing)
  local xmlPara = pandoc.Para({
    pandoc.RawInline("openxml", "<w:pPr>\n<w:spacing " .. spacing .. "/>\n</w:pPr>")
  })
  tappend(xmlPara.content, para.content)
  return xmlPara
end

local function removeParagraphPadding(contents) 
  if #contents > 0 then

    if #contents == 1 then
      if contents[1].t == "Para" then
        contents[1] = openXmlPara(contents[1], 'w:before="16" w:after="16"')
      end  
    else
      if contents[1].t == "Para" then 
        contents[1] = openXmlPara(contents[1], 'w:before="16"')
      end

      if contents[#contents].t == "Para" then 
        contents[#contents] = openXmlPara(contents[#contents], 'w:after="16"')
      end
    end
  end
end

-- Whether the docx writer ends these blocks with a paragraph (w:p).
-- A table cell has to end with one. Only blocks known to end with a
-- paragraph give true: tables, custom nodes and anything else give false.
local function endsWithParagraph(blocks)
  local last = blocks[#blocks]
  if last == nil then
    return false
  end
  local t = last.t
  if t == "Para" or t == "Plain" then
    -- the writer drops an empty paragraph
    return #last.content > 0
  elseif t == "Header" or t == "CodeBlock" or t == "HorizontalRule" then
    return true
  elseif t == "BlockQuote" then
    return endsWithParagraph(last.content)
  elseif t == "BulletList" or t == "OrderedList" then
    local item = last.content[#last.content]
    return item ~= nil and endsWithParagraph(item)
  elseif t == "DefinitionList" then
    local item = last.content[#last.content]
    local definitions = item and item[2] or {}
    return #definitions > 0 and endsWithParagraph(definitions[#definitions])
  elseif t == "Div" then
    -- a div with an id is followed by the end of its bookmark
    return is_regular_node(last) and last.identifier == "" and endsWithParagraph(last.content)
  elseif t == "Figure" then
    -- an image and its caption are two paragraphs, other figures are a table
    local body = last.content
    return last.identifier == "" and #last.caption.long > 0 and #body == 1 and
      (body[1].t == "Plain" or body[1].t == "Para") and
      #body[1].content == 1 and body[1].content[1].t == "Image"
  elseif t == "RawBlock" then
    return last.format == "openxml" and
      (last.text:match("</w:p>%s*$") ~= nil or last.text:match("<w:p%s*/>%s*$") ~= nil)
  end
  return false
end

return {
  -- TODO capitalization
  openXmlPara = openXmlPara,
  removeParagraphPadding = removeParagraphPadding,
  endsWithParagraph = endsWithParagraph
}