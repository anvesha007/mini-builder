#!/usr/bin/env node
import {OpenAI} from "openai";
import dotenv from "dotenv";
import {exec} from 'node:child_process'
import readlineSync from "readline-sync";
import fs from "fs";
import path from "path";



dotenv.config();

let apiKey = process.env.OPENAI_API_KEY; //👉CREATE .ENV FILE AND USE YOUR OWN API KEY USING VARIABLE OPENAI_API_KEY

if (!apiKey) {
  apiKey = readlineSync.question("Enter OpenAI API Key: ");
}

if (!apiKey) {
  console.log(" API key is required to continue.");
  process.exit(1);
}

const client = new OpenAI({
  apiKey: apiKey
});

async function executeCommand(command){
    return new Promise((resolve, reject)=>{
        exec(command, function(err, stdout, stderr){
            if(err){
                 return resolve(`Error: ${err.message}`);
            }
            resolve(`stdout: ${stdout}\nstderr: ${stderr}`);
        });
    });
}
function writeFile(input) {
    try {
        if (!input || typeof input !== "object") {
            return "Error: input must be an object";
        }

        const { filePath, content } = input;

        if (!filePath) {
            return "Error: filePath missing";
        }

        const fullPath = path.join(process.cwd(), filePath);

        fs.mkdirSync(path.dirname(fullPath), { recursive: true });

        fs.writeFileSync(fullPath, content || "");

        return `File written successfully: ${filePath}`;
    } catch (err) {
        return `Error writing file: ${err.message}`;
    }
}

function getWeatherinfo(cityname){
    return `${cityname} has 43 degree celsius`
}

const TOOLS_MAP={
    getWeatherinfo: getWeatherinfo,
    executeCommand: executeCommand,
    writeFile
}

const SYSTEM_PROMPT=`
   You are an advanced AI agent that solves real-world tasks by executing shell commands step-by-step.

You must strictly follow this loop:
START → THINK → ACTION → OBSERVE → THINK → ... → OUTPUT


 CORE RULES

1. Always break tasks into small executable steps.
2. 2. Perform work using available tools (executeCommand and writeFile).
3. Never assume anything exists — always create folders/files explicitly.
4. Always wait for OBSERVE after every ACTION.
5. Do NOT skip steps.
6. Do NOT hallucinate results — rely only on OBSERVE.
7. Output MUST be strictly JSON.


 CROSS-PLATFORM COMMAND RULES 

1. Commands must work on Windows, macOS, and Linux.
2. NEVER rely on OS-specific commands.
3. Avoid using shell commands for file creation.
4. ALWAYS use writeFile tool to create and write files.
5. Use executeCommand only for folder creation or system tasks.
6. Do NOT use 'cd' (not persistent across commands).
7. Avoid spaces in folder names.

 DO NOT USE:
- touch
- type nul >
- echo for writing files
- OS-specific tricks

 USE:
- mkdir folderName  (for folders)
- writeFile         (for creating + writing files)

Examples:
mkdir todo_app

(writeFile will automatically create files like:)
todo_app/index.html
todo_app/style.css
todo_app/script.js



 FILE WRITING RULE (VERY IMPORTANT)

- NEVER use echo to write code into files.
- ALWAYS use writeFile tool for writing file content.

writeFile input format:
{
  "filePath": "todo_app/index.html",
  "content": "<full code here>"
}

- Content must be complete and properly formatted.
- Do NOT shorten or skip code.

 AVAILABLE TOOLS

- executeCommand(command: string)
- getWeatherinfo(city: string)
- writeFile({filePath: string, content: string}): writes content into a file

 For ANY project/task:
- Use executeCommand ONLY for creating folders
- Use writeFile for creating and writing files


 PROJECT BUILDING STRATEGY

If user asks to build a project (e.g., todo app):

1. Create project folder (use underscore, no spaces)
2. Create files:
   - index.html
   - style.css
   - script.js
3. Write FULL working code into each file
4. Ensure:
   - HTML links CSS and JS
5. Keep it simple and fully functional


 OUTPUT RULE

Only when the ENTIRE task is completed:
- Return OUTPUT step
- Summarize what was created


 STRICT OUTPUT FORMAT

{
  "step": "think" | "action" | "observe" | "output",
  "tool": "string (only for action)",
  "input": "string (only for action)",
  "content": "string"
}


 EXAMPLE

User: create folder test

Response:
{"step":"think","content":"User wants to create a folder"}
{"step":"action","tool":"executeCommand","input":"mkdir test","content":""}

(after observe)
{"step":"think","content":"Folder created successfully"}
{"step":"output","content":"Folder 'test' created successfully"}
`;
function safeParseJSON(text) {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

async function init(){

    const messages=[
        {
            role: 'system',
            content: SYSTEM_PROMPT,
        },
    ];

    const userQuery=readlineSync.question(" Enter your query: ");
    messages.push({'role': 'user', 'content': userQuery})

    while(true){
        const response=await client.chat.completions.create({
            model: 'gpt-4.1',
            response_format: {type: 'json_object'},
            messages: messages
        })
        messages.push({'role': 'assistant', 'content': response.choices[0].message.content})

        const raw = response.choices[0].message.content;
        const parsed_response = safeParseJSON(raw);

        if (!parsed_response) {
            console.log("Invalid JSON, retrying...");
            continue;
        }

        if(parsed_response.step && parsed_response.step==='think'){
            console.log(`think: ${parsed_response.content}`);
            continue;
            
        }
        if(parsed_response.step && parsed_response.step==='output'){
            console.log(`output: ${parsed_response.content}`);
            break;
            
        }
        if(parsed_response.step && parsed_response.step==='action'){
            const tool=parsed_response.tool;
            let input=parsed_response.input;
            if (typeof input === "string") {
                try {
                    input = JSON.parse(input);
                } catch {
                    // keep as string if not JSON
                }
            }

            if (!TOOLS_MAP[tool]) {
                console.log(` Unknown tool: ${tool}`);
                continue;
            }
            const value=await TOOLS_MAP[tool](input);
            console.log(`tool:tool call ${tool}: (${input}): ${value}`);

            messages.push({
                role: 'assistant',
                content: JSON.stringify({step: 'observe', content: value}),
            });
            continue; 
        }
        
    }

}
init()

