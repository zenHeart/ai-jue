#!/bin/sh
read -r request
IFS= read -r reply < "$0.json"
printf '%s\n' "$reply"
while read -r request; do :; done
